import {
  createFreebuffAuth,
  isSameOriginRequest,
  type FreebuffAuth,
} from "@freebuff/auth";
import { createRealtimeTicket, publishRealtime } from "../freebuff-realtime/server.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { EVENTS, type AppEvent, type Category, type City, type PromoTier } from "../src/data";
import {
  DEFAULT_IMAGE,
  SITE_NAME,
  STATIC_SITEMAP_PATHS,
  categoryFromSlug,
  cityFromSlug,
  eventSeo,
  landingPaths,
  landingSeo,
  notFoundSeo,
  staticSeo,
  type SeoMeta,
} from "../src/seoMeta";

/* ---------------- Firebase (Google + email) sign-in ---------------- */
const FIREBASE_PROJECT_ID = "adda-dc8c2";
const FIREBASE_JWKS_URL = new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
);
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

interface AppUser {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
  /** Firebase says the address was proven (Google sign-in or a clicked link) */
  emailVerified?: boolean;
  /** server-controlled access — never trust a value sent by the client */
  role?: "user" | "admin";
  verifiedStatus?: "none" | "pending" | "verified" | "rejected";
}

/** Verify a Firebase ID token (RS256, Google Secure Token keys) into a session. */
async function userFromFirebase(request: Request): Promise<AppUser | null> {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  jwks ??= createRemoteJWKSet(FIREBASE_JWKS_URL);
  const { payload } = await jwtVerify(header.slice(7), jwks, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
    algorithms: ["RS256"],
    clockTolerance: 60,
  });
  const uid = payload.sub;
  if (!uid || uid.length > 128) throw new Error("firebase token has no subject");
  const email = typeof payload.email === "string" ? payload.email : undefined;
  const name =
    (typeof payload.name === "string" && payload.name) || email?.split("@")[0] || "Adda member";
  const picture = typeof payload.picture === "string" ? payload.picture : undefined;
  return { sub: `fb_${uid}`, name, email, picture, emailVerified: payload.email_verified === true };
}

/* ---------------- minimal structural types (avoid workers-types/DOM lib clash) ---------------- */
interface D1Bound {
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
interface D1Statement extends D1Bound {
  bind(...values: unknown[]): D1Bound;
}
interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Bound[]): Promise<unknown[]>;
  exec(sql: string): Promise<unknown>;
}

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: D1Database;
  FILES?: {
    put(
      key: string,
      value: ArrayBuffer | string,
      options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
    ): Promise<unknown>;
    get(key: string): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string; cacheControl?: string } } | null>;
  };
  REALTIME?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
  FREEBUFF_CLIENT_ID: string;
  FREEBUFF_ISSUER?: string;
  /** public address; optional — the serving host is used when it is absent */
  APP_ORIGIN?: string;
  /** comma-separated moderator emails (set as a Sites secret, never a var) */
  ADMIN_EMAILS?: string;
  /** one shared code that lifts a signed-in account to the admin role */
  MOD_CODE?: string;
  /** optional: Resend key — lets an organiser email the people who registered */
  RESEND_API_KEY?: string;
  /** optional: the From line on those emails, e.g. "adda <plans@yourdomain.com>" */
  EMAIL_FROM?: string;
  /** optional: Search Console HTML-tag token, injected as a meta tag */
  GOOGLE_SITE_VERIFICATION?: string;
  /** optional: GA4 measurement id (G-XXXXXXX); enables analytics + SPA pageviews */
  GA_MEASUREMENT_ID?: string;
}

interface EventRow {
  id: string;
  title: string;
  category: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
  starts_at: string;
  host_sub: string | null;
  host_name: string;
  host_initials: string;
  host_color: string;
  host_verified: number;
  price: number;
  capacity: number;
  attendees: number;
  reactions: number;
  vibes: string;
  blurb: string;
  about: string;
  emoji: string;
  gradient: string;
  cover: string | null;
  photos: string | null;
  route: string | null;
  live: number;
  going: string;
  promo_tier: string | null;
  promo_started_at: number | null;
  promo_days_left: number | null;
  promo_impressions: number | null;
  promo_clicks: number | null;
  promo_spent: number | null;
  status: string;
  venue_note: string | null;
  venue_exact: number;
  safety: string | null;
  terms: string | null;
  cancelled_at: string | null;
  cancelled_reason: string | null;
}

interface ChatRow {
  id: number;
  event_id: string;
  user_sub: string;
  author_name: string;
  author_color: string;
  body: string;
  created_at: string;
}

/* ---------------- setup ---------------- */
/* One wrapped app per host name. The worker answers on the preview address and
   on any address added in front of it (workers.dev, a custom domain), and the
   sign-in callback, cookies and origin checks must follow the address the
   browser used — otherwise the moderator console rejects its own POSTs. */
const apps = new Map<string, (request: Request, env: Env) => Promise<Response>>();
const auths = new Map<string, FreebuffAuth>();
let schemaReady: Promise<void> | undefined;

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  starts_at TEXT NOT NULL,
  host_sub TEXT,
  host_name TEXT NOT NULL,
  host_initials TEXT NOT NULL,
  host_color TEXT NOT NULL,
  host_verified INTEGER NOT NULL DEFAULT 0,
  price INTEGER NOT NULL DEFAULT 0,
  capacity INTEGER NOT NULL DEFAULT 30,
  attendees INTEGER NOT NULL DEFAULT 0,
  reactions INTEGER NOT NULL DEFAULT 0,
  vibes TEXT NOT NULL DEFAULT '[]',
  blurb TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '[]',
  emoji TEXT NOT NULL DEFAULT '🎉',
  gradient TEXT NOT NULL DEFAULT '["#6C2BFF","#FF4FD8"]',
  cover TEXT,
  photos TEXT NOT NULL DEFAULT '[]',
  route TEXT,
  live INTEGER NOT NULL DEFAULT 0,
  going TEXT NOT NULL DEFAULT '[]',
  promo_tier TEXT,
  promo_started_at INTEGER,
  promo_days_left INTEGER DEFAULT 0,
  promo_impressions INTEGER DEFAULT 0,
  promo_clicks INTEGER DEFAULT 0,
  promo_spent INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  `CREATE TABLE IF NOT EXISTS joins (
  event_id TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, user_sub)
)`,
  "CREATE TABLE IF NOT EXISTS chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL, user_sub TEXT NOT NULL, author_name TEXT NOT NULL, author_color TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE INDEX IF NOT EXISTS idx_chat_event ON chat_messages(event_id, id)",
  "CREATE INDEX IF NOT EXISTS idx_joins_event ON joins(event_id)",
  `CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, user_sub TEXT, name TEXT NOT NULL, rating INTEGER NOT NULL DEFAULT 5, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS users (sub TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', email TEXT, picture TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  /* ---- real reach per plan: page views, card clicks, register clicks and the
     Instagram reach the organiser records from their own insights ---- */
  `CREATE TABLE IF NOT EXISTS event_metrics (
    event_id TEXT PRIMARY KEY,
    views INTEGER NOT NULL DEFAULT 0,
    clicks INTEGER NOT NULL DEFAULT 0,
    register_clicks INTEGER NOT NULL DEFAULT 0,
    ig_reach INTEGER
  )`,
  "CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at)",
  /* ---- organiser verification: nothing is verified until an admin approves ---- */
  `CREATE TABLE IF NOT EXISTS organiser_verifications (
    id TEXT PRIMARY KEY,
    user_sub TEXT NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT,
    decided_by TEXT,
    decision_note TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS idx_verify_status ON organiser_verifications(status, created_at)",
  /* ---- confidential incident reports (harassment, theft, safety, medical) ---- */
  `CREATE TABLE IF NOT EXISTS incident_reports (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    user_sub TEXT,
    reporter_name TEXT NOT NULL DEFAULT 'Anonymous',
    category TEXT NOT NULL DEFAULT 'other',
    severity TEXT NOT NULL DEFAULT 'medium',
    message TEXT NOT NULL,
    contact TEXT,
    anonymous INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'open',
    lat REAL,
    lng REAL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS idx_incident_event ON incident_reports(event_id, status)",
  /* ---- organiser -> attendee announcements (cancel, venue change, emergency) ---- */
  `CREATE TABLE IF NOT EXISTS event_notifications (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'info',
    message TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  "CREATE INDEX IF NOT EXISTS idx_notify_event ON event_notifications(event_id, created_at)",
  /* ---- organiser email notices: the log holds counts, never addresses ---- */
  `CREATE TABLE IF NOT EXISTS event_email_sends (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    subject TEXT NOT NULL,
    body_hash TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'info',
    sent INTEGER NOT NULL DEFAULT 0,
    skipped INTEGER NOT NULL DEFAULT 0,
    sent_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  "CREATE INDEX IF NOT EXISTS idx_email_sends_event ON event_email_sends(event_id, created_at)",
  /* ---- moderation + admin trail ---- */
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_sub TEXT,
    action TEXT NOT NULL,
    target TEXT,
    detail TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  /* ---- hero banner slots: sales, occasions, festivals (admin-managed) ---- */
  `CREATE TABLE IF NOT EXISTS banners (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL DEFAULT 'sale',
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    cta_label TEXT NOT NULL DEFAULT 'Know more',
    cta_url TEXT NOT NULL DEFAULT '/',
    image TEXT,
    image_w INTEGER NOT NULL DEFAULT 0,
    image_h INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    ends_at TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  "CREATE INDEX IF NOT EXISTS idx_banners_active ON banners(active, created_at)",
  `CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS uploads (key TEXT PRIMARY KEY, user_sub TEXT NOT NULL, bytes INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS files (
  key TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL DEFAULT 0,
  body BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`,
  "CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads(user_sub, created_at)",
  "CREATE INDEX IF NOT EXISTS idx_events_host ON events(host_sub)",
];

const SEED_CHAT: [eventId: string, who: string, body: string][] = [
  ["e10", "Zoya", "shuttle seats — I've got 3 free in my car from Sector 17"],
  ["e10", "Aman", "room B is going to be illegal 🔊"],
  ["e10", "Tanya", "reaching at 9:30, someone save me a spot"],
  ["e7", "Dhruv", "tyres checked, fuel filled, alarm set for 4:45 🫡"],
  ["e7", "Vansh", "egg buns stop at Kalka is non-negotiable"],
  ["e7", "Manpreet", "I'll follow the lead car, no overtaking at the canal bridge"],
  ["e1", "Rimjhim", "bringing the karaoke mic + extra chai cups"],
  ["e1", "Dhruv", "rooftop lights are already up ✨"],
  ["e3", "Isha", "sunset set starts at 6:12 exactly, don't be late"],
  ["e3", "Aman", "table for 4 booked — drop a message if you're solo"],
  ["e13", "Harsh", "full gear mandatory, no gear no convoy"],
  ["e13", "Vansh", "meeting at the Pinjore bypass at 6:15"],
  ["e5", "Tanya", "catan rematch. I'm winning this time."],
  ["e5", "Manpreet", "bringing the cold brew, someone bring pancakes energy"],
  ["e4", "Nikhil", "earplugs in the bag, ears protected 🎸"],
  ["e16", "Zoya", "photographers are shooting free — sign up in thread"],
  ["e8", "Sehaj", "first time on stage, please be gentle 🙏"],
  ["e12", "Manpreet", "budget challenge: best find under ₹300 wins"],
];

const CHAT_SEED_BODIES = SEED_CHAT.map(([event, who, body]) => ({ event, who, body }));

async function ensureSchema(env: Env): Promise<void> {
  schemaReady ??= (async () => {
    // D1's exec() splits multi-line statements; prepare+batch handles them safely.
    await env.DB.batch(SCHEMA_STATEMENTS.map((sql) => env.DB.prepare(sql)));
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM events").first<{ n: number }>();
    /* One-off repair: an earlier build seeded these rows against an epoch-era
       clock (all dates landed in 1970). Drop only those system rows and seed
       them again with real dates — user-created plans are never touched. */
    const brokenSeeds = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM events WHERE starts_at LIKE '1970-%' AND host_sub IS NULL")
      .first<{ n: number }>();
    const needsRepair = Number(brokenSeeds?.n ?? 0) > 0;
    if (needsRepair) {
      await env.DB.prepare("DELETE FROM events WHERE starts_at LIKE '1970-%' AND host_sub IS NULL").run();
    }
    if (Number(count?.n ?? 0) === 0 || needsRepair) {
      const stmts = EVENTS.map((e) =>
        env.DB.prepare(
          `INSERT OR IGNORE INTO events
           (id,title,category,city,area,lat,lng,starts_at,host_sub,host_name,host_initials,host_color,host_verified,
            price,capacity,attendees,reactions,vibes,blurb,about,emoji,gradient,route,live,going,
            promo_tier,promo_started_at,promo_days_left,promo_impressions,promo_clicks,promo_spent)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).bind(
          e.id,
          e.title,
          e.category,
          e.city,
          e.area,
          e.lat,
          e.lng,
          e.startsAt,
          null,
          e.host.name,
          e.host.initials,
          e.host.color,
          e.host.verified ? 1 : 0,
          e.price,
          e.capacity,
          e.attendees,
          e.reactions,
          JSON.stringify(e.vibes),
          e.blurb,
          JSON.stringify(e.about),
          e.emoji,
          JSON.stringify(e.gradient),
          e.route ? JSON.stringify(e.route) : null,
          e.live ? 1 : 0,
          JSON.stringify(e.going),
          e.promotion?.tier ?? null,
          e.promotion?.startedAt ?? null,
          e.promotion?.daysLeft ?? 0,
          e.promotion?.impressions ?? 0,
          e.promotion?.clicks ?? 0,
          e.promotion?.spent ?? 0,
        ),
      );
      await env.DB.batch(stmts);
    }
    // Columns added after the first deploy — applied lazily, never destructive.
    const cols = await env.DB.prepare("PRAGMA table_info(events)").all<{ name: string }>();
    const hasCol = (name: string) => cols.results.some((c) => c.name === name);
    const addEventCols: [string, string][] = [
      ["cover", "TEXT"],
      ["photos", "TEXT"],
      ["status", "TEXT NOT NULL DEFAULT 'active'"],
      ["venue_note", "TEXT"],
      ["venue_exact", "INTEGER NOT NULL DEFAULT 0"],
      ["safety", "TEXT"],
      ["terms", "TEXT"],
      ["cancelled_at", "TEXT"],
      ["cancelled_reason", "TEXT"],
    ];
    for (const [name, type] of addEventCols) {
      if (!hasCol(name)) await env.DB.prepare(`ALTER TABLE events ADD COLUMN ${name} ${type}`).run();
    }
    const uCols = await env.DB.prepare("PRAGMA table_info(users)").all<{ name: string }>();
    const hasUserCol = (name: string) => uCols.results.some((c) => c.name === name);
    const addUserCols: [string, string][] = [
      ["role", "TEXT NOT NULL DEFAULT 'user'"],
      ["verified_status", "TEXT NOT NULL DEFAULT 'none'"],
      ["verification_requested_at", "TEXT"],
      ["verification_decided_at", "TEXT"],
      ["verification_note", "TEXT"],
      /* email_ok marks an address the sign-in provider proved; email_off is the
         attendee's own switch to stop organiser emails */
      ["email_ok", "INTEGER NOT NULL DEFAULT 0"],
      ["email_off", "INTEGER NOT NULL DEFAULT 0"],
      /* random key inside the "stop these emails" link, so the link needs no sign-in */
      ["email_token", "TEXT"],
    ];
    for (const [name, type] of addUserCols) {
      if (!hasUserCol(name)) await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${name} ${type}`).run();
    }
    const bCols = await env.DB.prepare("PRAGMA table_info(banners)").all<{ name: string }>();
    const hasBannerCol = (name: string) => bCols.results.some((c) => c.name === name);
    const addBannerCols: [string, string][] = [
      ["image", "TEXT"],
      ["image_w", "INTEGER NOT NULL DEFAULT 0"],
      ["image_h", "INTEGER NOT NULL DEFAULT 0"],
    ];
    for (const [name, type] of addBannerCols) {
      if (!hasBannerCol(name)) await env.DB.prepare(`ALTER TABLE banners ADD COLUMN ${name} ${type}`).run();
    }
    // One-off migration: the launch boost prices are now ₹49 (24h) and ₹149 (7d).
    // Exact legacy amounts only, so real stacked spend is never rewritten.
    await env.DB.batch([
      env.DB.prepare("UPDATE events SET promo_tier = 'trending', promo_spent = 149 WHERE promo_tier = 'hero' AND promo_spent = 1999"),
      env.DB.prepare("UPDATE events SET promo_spent = 149 WHERE promo_tier = 'trending' AND promo_spent = 999"),
      env.DB.prepare("UPDATE events SET promo_spent = 49, promo_days_left = 1 WHERE promo_tier = 'spotlight' AND promo_spent = 499"),
    ]);
    const chatCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM chat_messages").first<{ n: number }>();
    if (Number(chatCount?.n ?? 0) === 0) {
      const palette = ["#FF4FD8", "#6C2BFF", "#2FE6E6", "#FF7A1A", "#FF2E86"];
      const chatStmts = CHAT_SEED_BODIES.map((m, i) =>
        env.DB.prepare(
          `INSERT OR IGNORE INTO chat_messages (id, event_id, user_sub, author_name, author_color, body, created_at)
           VALUES (?,?,?,?,?, ?, datetime('now', ?))`,
        ).bind(
          -(i + 1),
          m.event,
          `seed:${m.who}`,
          m.who,
          palette[i % palette.length],
          m.body,
          `-${CHAT_SEED_BODIES.length - i} minutes`,
        ),
      );
      await env.DB.batch(chatStmts);
    }
  })();
  return schemaReady;
}

/* ---------------- helpers ---------------- */
const jsonField = <T>(value: string | null | undefined, fallback: T): T => {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

type EventViewer = { sub: string; role?: string } | null;

/* What one viewer may see on one plan:
   venue     — the exact street address and pin (host, admin, registered attendee);
   roster    — who has registered (host or admin only);
   analytics — promotion delivery and spend numbers (host or admin only). */
interface EventAudience {
  sub: string | null;
  venue: boolean;
  roster: boolean;
  analytics: boolean;
}

function audienceOf(row: EventRow, viewer: EventViewer, registered: boolean): EventAudience {
  const host = !!viewer && !!row.host_sub && row.host_sub === viewer.sub;
  const admin = viewer?.role === "admin";
  return {
    sub: viewer?.sub ?? null,
    venue: admin || host || registered,
    roster: admin || host,
    analytics: admin || host,
  };
}

/* Everyone without venue rights only gets the area-level pin: the street address
   is dropped, the "exact pin" claim is dropped, and precise coordinates are
   rounded to roughly a neighbourhood grid. */
function rowToEvent(row: EventRow, audience: EventAudience): AppEvent {
  const approx = (n: number) => Math.round(n * 100) / 100;
  const hidePin = !audience.venue && !!row.venue_exact;
  const promotion =
    row.promo_tier && row.promo_started_at !== null
      ? {
          tier: row.promo_tier as PromoTier,
          startedAt: row.promo_started_at,
          daysLeft: row.promo_days_left ?? 0,
          /* Delivery and spend are private numbers: only the organiser (and
             admins) get them. Public responses carry the placement alone. */
          ...(audience.analytics
            ? {
                impressions: row.promo_impressions ?? 0,
                clicks: row.promo_clicks ?? 0,
                spent: row.promo_spent ?? 0,
              }
            : {}),
        }
      : null;
  return {
    id: row.id,
    title: row.title,
    category: row.category as Category,
    city: row.city as City,
    area: row.area,
    lat: hidePin ? approx(row.lat) : row.lat,
    lng: hidePin ? approx(row.lng) : row.lng,
    startsAt: row.starts_at,
    host: {
      name: row.host_name,
      initials: row.host_initials,
      color: row.host_color,
      verified: !!row.host_verified,
    },
    owned: !!row.host_sub && !!audience.sub && row.host_sub === audience.sub,
    price: row.price,
    capacity: row.capacity,
    attendees: row.attendees,
    reactions: row.reactions,
    vibes: jsonField<string[]>(row.vibes, []),
    blurb: row.blurb,
    about: jsonField<string[]>(row.about, []),
    emoji: row.emoji,
    gradient: jsonField<[string, string]>(row.gradient, ["#6C2BFF", "#FF4FD8"]),
    cover: row.cover || undefined,
    photos: jsonField<string[]>(row.photos, []).slice(0, MAX_PHOTOS),
    route: jsonField<[number, number][] | null>(row.route, null) ?? undefined,
    live: !!row.live,
    going: audience.roster ? jsonField<string[]>(row.going, []) : [],
    promotion,
    status: (row.status || "active") as "active" | "cancelled" | "completed",
    venueNote: audience.venue ? row.venue_note ?? undefined : undefined,
    venueExact: audience.venue ? !!row.venue_exact : false,
    safety: jsonField<Record<string, boolean>>(row.safety, {}),
    terms: row.terms?.trim() ? row.terms : undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    cancelledReason: row.cancelled_reason ?? undefined,
  };
}

async function getEvent(env: Env, id: string): Promise<EventRow | null> {
  return env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(id).first<EventRow>();
}

async function isMember(env: Env, eventId: string, sub: string): Promise<boolean> {
  const row = await env.DB
    .prepare("SELECT 1 AS ok FROM joins WHERE event_id = ? AND user_sub = ?")
    .bind(eventId, sub)
    .first<{ ok: number }>();
  return !!row;
}

const displayName = (user: { name?: string; email?: string }) =>
  (user.name || user.email?.split("@")[0] || "Guest").slice(0, 40);

const initialsOf = (name: string) =>
  name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "U";

const COLORS = ["#6C2BFF", "#FF4FD8", "#2FE6E6", "#FF7A1A", "#FF2E86", "#CBFF3D", "#FFC53D"];
const colorFor = (sub: string) => {
  let h = 0;
  for (let i = 0; i < sub.length; i++) h = (h * 31 + sub.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
};

/** The address that answered this request. `APP_ORIGIN` wins when it is set;
    otherwise the serving host is used, so a deploy needs no extra config. */
const appOrigin = (request: Request, env: Env) =>
  (env.APP_ORIGIN ?? "").trim().replace(/\/$/, "") || new URL(request.url).origin;

/* Same-origin means the host that served this request, or the configured one. */
const sameOrigin = (request: Request, env: Env) =>
  isSameOriginRequest(request, new URL(request.url).origin) ||
  (Boolean(env.APP_ORIGIN?.trim()) && isSameOriginRequest(request, appOrigin(request, env)));

/* ---------------- access, throttling, audit ---------------- */
interface Access {
  role: "user" | "admin";
  verifiedStatus: "none" | "pending" | "verified" | "rejected";
}

/** Roles and verification live in D1 — the client never sends either. */
async function loadAccess(
  env: Env,
  sub: string,
  email?: string,
  emailVerified = false,
): Promise<Access> {
  const row = await env.DB
    .prepare("SELECT role, verified_status FROM users WHERE sub = ?")
    .bind(sub)
    .first<{ role: string | null; verified_status: string | null }>();
  const listed = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  /* An allowlisted address only counts when Firebase proved the address.
     Otherwise anyone could sign up with a moderator address (password
     sign-up does not check ownership) and inherit the role. A stored account
     for the same address also counts: Firebase refuses a second sign-up for
     an address that already has an account, so nobody else can claim it.
     Each sign-in runs rememberUser, which keeps that row up to date. */
  let proved = !!email && emailVerified;
  if (!proved && email && listed.includes(email.toLowerCase())) {
    const known = await env.DB
      .prepare("SELECT email_ok FROM users WHERE lower(email) = ? LIMIT 1")
      .bind(email.toLowerCase())
      .first<{ email_ok: number }>();
    proved = !!known;
  }
  const allowlisted = proved && listed.includes(email!.toLowerCase());
  /* A moderator row can sit under an older sign-in id (for example after
     moving from Google to email sign-in). When Firebase proved the address,
     that same address also opens the role it already holds. */
  let emailAdmin = false;
  if (row?.role !== "admin" && email && emailVerified) {
    const byEmail = await env.DB
      .prepare("SELECT 1 AS ok FROM users WHERE lower(email) = ? AND role = 'admin' LIMIT 1")
      .bind(email.toLowerCase())
      .first<{ ok: number }>();
    emailAdmin = !!byEmail;
  }
  const role = row?.role === "admin" || emailAdmin || allowlisted ? "admin" : "user";
  const vs = row?.verified_status;
  const verifiedStatus =
    vs === "pending" || vs === "verified" || vs === "rejected" ? vs : "none";
  return { role, verifiedStatus };
}

async function audit(
  env: Env,
  actorSub: string | null,
  action: string,
  target: string | null,
  detail?: string,
): Promise<void> {
  try {
    await env.DB.prepare("INSERT INTO audit_logs (actor_sub, action, target, detail) VALUES (?,?,?,?)")
      .bind(actorSub, action, target, detail?.slice(0, 400) ?? null)
      .run();
  } catch (err) {
    console.error("audit write failed", err);
  }
}

/** Organiser → attendee announcement, surfaced on the dashboard. */
async function notifyAttendees(
  env: Env,
  eventId: string,
  kind: string,
  message: string,
  actorSub: string | null,
): Promise<void> {
  try {
    await env.DB.prepare(
      "INSERT INTO event_notifications (id, event_id, kind, message, created_by) VALUES (?,?,?,?,?)",
    )
      .bind(crypto.randomUUID().slice(0, 10), eventId, kind, message.slice(0, 300), actorSub)
      .run();
  } catch (err) {
    console.error("notification failed", err);
  }
}

/* ---------------- organiser email notices ---------------- */
/* The organiser writes to the people who registered. The server keeps every
   address inside the database: the organiser never sees one, and no email is
   ever put in a shared "to" line. */

const NOTICE_KINDS = ["location", "time", "venue", "price", "reminder", "safety", "info"] as const;

const SHORT_LINK_HOSTS = [
  "bit.ly",
  "t.co",
  "tinyurl.com",
  "goo.gl",
  "is.gd",
  "cutt.ly",
  "rb.gy",
  "ow.ly",
  "buff.ly",
  "rebrand.ly",
  "shorturl.at",
];

/* words that make a notice look like a spam or phishing message */
const SPAM_WORDS = [
  "password",
  "one time password",
  "otp",
  "cvv",
  "upi pin",
  "atm pin",
  "card number",
  "bank account",
  "ifsc",
  "gift card",
  "seed phrase",
  "bitcoin",
  "crypto",
  "verify your account",
  "confirm your account",
  "claim your prize",
  "you have won",
  "lottery",
  "click here to claim",
  "guaranteed returns",
  "earn from home",
  "work from home",
];

/** Say why a notice is refused, or null when it is fine to send. */
function noticeBlocker(text: string): string | null {
  const body = text.toLowerCase();
  const links = text.match(/\b(?:https?:\/\/|www\.)[^\s]+/gi) ?? [];
  if (links.length > 3) return "Too many links in one email — use 3 or fewer.";
  for (const link of links) {
    let host = "";
    try {
      host = new URL(link.startsWith("www.") ? `https://${link}` : link).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    if (SHORT_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)))
      return "Shortened links are blocked — paste the full address instead.";
  }
  const hit = SPAM_WORDS.find((w) => body.includes(w));
  if (hit)
    return `This looks like a spam or phishing email ("${hit}"), so it was not sent. Write the update in your own words.`;
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length > 60 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.6)
    return "Write the email in normal capital letters, not all capitals.";
  return null;
}

/** Small, stable hash so the same notice cannot be sent twice in a row. */
function hashText(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

/** Send one email to one person, through Resend. Never a list in "to". */
async function sendOneEmail(env: Env, to: string, subject: string, text: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const from = (env.EMAIL_FROM ?? "").trim() || "adda <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
    });
    if (!res.ok) console.error("resend said no", res.status, (await res.text()).slice(0, 200));
    return res.ok;
  } catch (err) {
    console.error("email failed", err);
    return false;
  }
}

/** A random key for the one-click stop link. 128 bits, so nobody can guess it. */
function newEmailToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The small page a person lands on after they click "stop these emails". */
function emailStopPage(opts: {
  heading: string;
  body: string;
  undoHref?: string;
  origin: string;
}): Response {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${htmlEscape(opts.heading)} — adda</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F4EFE6;color:#16121F;
    font-family:ui-monospace,SFMono-Regular,Menlo,monospace;padding:24px}
  .card{max-width:440px;background:#FFFDF8;border:3px solid #16121F;border-radius:20px;padding:24px;
    box-shadow:7px 7px 0 #16121F}
  h1{font-size:22px;margin:0 0 8px;line-height:1.2}
  p{font-size:14px;line-height:1.5;margin:0 0 12px}
  a{display:inline-block;background:#C8F751;color:#16121F;border:2px solid #16121F;border-radius:10px;
    padding:8px 12px;font-weight:700;text-decoration:none;font-size:13px}
</style></head>
<body><div class="card">
  <h1>${htmlEscape(opts.heading)}</h1>
  <p>${htmlEscape(opts.body)}</p>
  ${opts.undoHref ? `<p><a href="${htmlEscape(opts.undoHref)}">Turn plan emails back on</a></p>` : ""}
  <p><a href="${htmlEscape(opts.origin)}/">Back to adda</a></p>
</div></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
    },
  });
}

/** Returns false once the caller has used up its allowance in the window. */
async function underRateLimit(env: Env, key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const row = await env.DB.prepare("SELECT window_start, count FROM rate_limits WHERE key = ?")
    .bind(key)
    .first<{ window_start: number; count: number }>();
  if (!row || now - row.window_start > windowMs) {
    await env.DB.prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?,?,1)
       ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`,
    )
      .bind(key, now)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").bind(key).run();
  return true;
}

/* ---------------- venue + draft validation ---------------- */
const CITY_CENTRE: Record<string, [number, number]> = {
  Chandigarh: [30.7375, 76.78],
  Mohali: [30.71, 76.7],
  Panchkula: [30.695, 76.856],
};

/** The pin must sit near the chosen city, so a bad coordinate never ships. */
function pinIsPlausible(city: string, lat: number, lng: number): boolean {
  const centre = CITY_CENTRE[city];
  if (!centre) return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  return Math.abs(lat - centre[0]!) <= 0.35 && Math.abs(lng - centre[1]!) <= 0.35;
}

export const SAFETY_KEYS = [
  "capacity",
  "exits",
  "firstAid",
  "security",
  "fire",
  "contact",
  "permission",
] as const;

function cleanSafety(input: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of SAFETY_KEYS) out[key] = Boolean((input as Record<string, unknown>)[key]);
  return out;
}

function cleanCover(raw: unknown): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.startsWith("/uploads/") && UPLOAD_KEY.test(value.slice("/uploads/".length))) {
    return value.slice(0, 300);
  }
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href.slice(0, 300);
  } catch {
    return null;
  }
  return null;
}

/* An event carries its cover plus up to six extra photos in the same gallery. */
const MAX_PHOTOS = 6;
function cleanPhotos(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const url = cleanCover(item);
    if (url && !out.includes(url)) out.push(url);
    if (out.length >= MAX_PHOTOS) break;
  }
  return out;
}

const MAX_LEAD_MS = 400 * 24 * 3600_000;

async function listEvents(env: Env, viewer: EventViewer, registered: Set<string>): Promise<AppEvent[]> {
  const rows = await env.DB
    .prepare(
      `SELECT * FROM events
       ORDER BY (status = 'active') DESC,
                (promo_tier = 'hero') DESC, (promo_tier = 'trending') DESC,
                (promo_tier = 'spotlight') DESC, live DESC, starts_at ASC`,
    )
    .all<EventRow>();
  return rows.results.map((r) => rowToEvent(r, audienceOf(r, viewer, registered.has(r.id))));
}

/* Remember who signed in so the dashboard can show participant names.
   Throttled per isolate so the polling bootstrap never burns write quota. */
const lastUserSync: Record<string, number> = {};
async function rememberUser(env: Env, user: AppUser): Promise<void> {
  const now = Date.now();
  if (now - (lastUserSync[user.sub] ?? 0) < 6 * 3600_000) return;
  lastUserSync[user.sub] = now;
  try {
    await env.DB.prepare(
      `INSERT INTO users (sub, name, email, email_ok, picture, updated_at) VALUES (?,?,?,?,?,datetime('now'))
       ON CONFLICT(sub) DO UPDATE SET name = excluded.name,
         email = COALESCE(excluded.email, users.email),
         email_ok = CASE WHEN excluded.email_ok = 1 THEN 1 ELSE users.email_ok END,
         picture = COALESCE(excluded.picture, users.picture),
         updated_at = datetime('now')`,
    )
      .bind(
        user.sub,
        displayName(user),
        user.email ?? null,
        user.emailVerified === true ? 1 : 0,
        user.picture ?? null,
      )
      .run();
  } catch (err) {
    console.error("user sync failed", err);
  }
}

/* Uploaded cover photos are served from /uploads/<key>. The bytes go to the R2
   bucket when one is bound. An account without R2 keeps them in D1 instead, so
   the upload button works on either setup. D1 holds about 1 MB in a row. */
const UPLOAD_KEY = /^covers\/[A-Za-z0-9-]{8,64}\.(jpg|jpeg|png|webp|gif)$/;
const UPLOAD_CACHE = "public, max-age=31536000, immutable";
const D1_UPLOAD_B64_MAX = 1_150_000;

interface StoredFile {
  body: ReadableStream | ArrayBuffer | Uint8Array | number[];
  mime: string;
  cache: string;
}

async function readCover(env: Env, key: string): Promise<StoredFile | null> {
  if (env.FILES) {
    const obj = await env.FILES.get(key);
    if (!obj) return null;
    return {
      body: obj.body,
      mime: obj.httpMetadata?.contentType ?? "image/jpeg",
      cache: obj.httpMetadata?.cacheControl ?? UPLOAD_CACHE,
    };
  }
  const row = await env.DB.prepare("SELECT mime, body FROM files WHERE key = ?")
    .bind(key)
    .first<{ mime: string | null; body: ArrayBuffer | Uint8Array | number[] | null }>();
  if (!row?.body) return null;
  const body = row.body instanceof ArrayBuffer ? row.body : new Uint8Array(row.body as Uint8Array).buffer;
  return { body, mime: row.mime ?? "image/jpeg", cache: UPLOAD_CACHE };
}

async function serveUpload(env: Env, key: string): Promise<Response> {
  const notFound = new Response("Not found", { status: 404 });
  if (!UPLOAD_KEY.test(key)) return notFound;
  try {
    const file = await readCover(env, key);
    if (!file) return notFound;
    return new Response(file.body as BodyInit, {
      headers: {
        "Content-Type": file.mime,
        "Cache-Control": file.cache,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("upload read failed", err);
    return new Response("Upload unavailable", { status: 502 });
  }
}

/* ---------------- SEO: per-route head, robots.txt, sitemap.xml ---------------- */

const htmlEscape = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

interface SeoRow {
  id: string;
  title: string;
  blurb: string;
  category: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
  starts_at: string;
  price: number;
  capacity: number;
  attendees: number;
  cover: string | null;
  status: string;
  host_name: string;
  host_verified: number;
}

/* Only public columns — the street address never reaches a meta tag. */
async function seoEventRow(env: Env, id: string): Promise<SeoRow | null> {
  try {
    await ensureSchema(env);
    return await env.DB
      .prepare(
        `SELECT id,title,blurb,category,city,area,lat,lng,starts_at,price,capacity,attendees,
                cover,status,host_name,host_verified
           FROM events WHERE id = ?`,
      )
      .bind(id)
      .first<SeoRow>();
  } catch (err) {
    console.error("seo event lookup failed", err);
    return null;
  }
}

async function seoForPath(env: Env, url: URL): Promise<SeoMeta | null> {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const origin = url.origin;

  const fixed = staticSeo(path, origin);
  if (fixed) return fixed;

  const eventMatch = /^\/events\/([A-Za-z0-9_-]{1,40})$/.exec(path);
  if (eventMatch) {
    const row = await seoEventRow(env, eventMatch[1]!);
    if (!row) return notFoundSeo(origin);
    return eventSeo(
      {
        id: row.id,
        title: row.title,
        blurb: row.blurb,
        category: row.category,
        city: row.city,
        area: row.area,
        lat: row.lat,
        lng: row.lng,
        startsAt: row.starts_at,
        price: row.price,
        capacity: row.capacity,
        attendees: row.attendees,
        cover: row.cover,
        status: row.status,
        host: { name: row.host_name, verified: !!row.host_verified },
      },
      origin,
    );
  }

  const landing = /^\/events-in\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(path);
  if (landing) {
    const city = cityFromSlug(landing[1]);
    const category = landing[2] ? categoryFromSlug(landing[2]) : null;
    if (!city || (landing[2] && !category)) return notFoundSeo(origin);
    return landingSeo(city, category, origin);
  }

  return null;
}

function seoHead(meta: SeoMeta, origin: string, env: Env): string {
  const url = `${origin}${meta.path}`;
  const rawImage = meta.image || DEFAULT_IMAGE;
  const image = /^https?:\/\//i.test(rawImage)
    ? rawImage
    : `${origin}${rawImage.startsWith("/") ? "" : "/"}${rawImage}`;

  const tags = [
    `<title>${htmlEscape(meta.title)}</title>`,
    `<meta name="description" content="${htmlEscape(meta.description)}">`,
    `<meta name="robots" content="${meta.noindex ? "noindex, nofollow" : "index, follow"}">`,
    /* a soft 404 gets no canonical — there is nothing real to point at */
    ...(meta.path === "/404" ? [] : [`<link rel="canonical" href="${htmlEscape(url)}">`]),
    `<meta property="og:title" content="${htmlEscape(meta.title)}">`,
    `<meta property="og:description" content="${htmlEscape(meta.description)}">`,
    `<meta property="og:url" content="${htmlEscape(url)}">`,
    `<meta property="og:type" content="${meta.type ?? "website"}">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:locale" content="en_IN">`,
    `<meta property="og:image" content="${htmlEscape(image)}">`,
    `<meta property="og:image:alt" content="${htmlEscape(meta.title)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${htmlEscape(meta.title)}">`,
    `<meta name="twitter:description" content="${htmlEscape(meta.description)}">`,
    `<meta name="twitter:image" content="${htmlEscape(image)}">`,
  ];

  const verification = (env.GOOGLE_SITE_VERIFICATION ?? "").trim();
  if (verification) {
    tags.push(`<meta name="google-site-verification" content="${htmlEscape(verification)}">`);
  }

  const ga = (env.GA_MEASUREMENT_ID ?? "").trim();
  if (/^G-[A-Z0-9]{4,20}$/i.test(ga)) {
    tags.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>`,
      /* consent is denied until the visitor accepts the banner; the site then
         lifts analytics_storage with gtag('consent','update') */
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});gtag('js',new Date());gtag('config','${ga}');</script>`,
    );
  }

  if (meta.jsonLd && meta.jsonLd.length > 0) {
    const payload = JSON.stringify({ "@context": "https://schema.org", "@graph": meta.jsonLd });
    tags.push(
      `<script type="application/ld+json">${payload.replace(/</g, "\\u003c")}</script>`,
    );
  }

  return tags.join("\n    ");
}

function injectSeo(html: string, meta: SeoMeta, origin: string, env: Env): string {
  const stripped = html
    .replace(
      /<meta\s+(?:property|name)="(?:og:[^"]+|twitter:[^"]+|description|robots|google-site-verification)"[^>]*>\s*/gi,
      "",
    )
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "");
  return stripped.replace("</head>", `    ${seoHead(meta, origin, env)}\n  </head>`);
}

/* Every HTML navigation goes through here: static assets pass straight
   through, pages get their own title/description/canonical/OG/JSON-LD. */
async function servePage(request: Request, env: Env): Promise<Response> {
  const asset = await env.ASSETS.fetch(request);
  if (request.method !== "GET" && request.method !== "HEAD") return asset;
  if (!(asset.headers.get("content-type") ?? "").includes("text/html")) return asset;

  const url = new URL(request.url);
  let meta: SeoMeta | null = null;
  try {
    meta = await seoForPath(env, url);
  } catch (err) {
    console.error("seo head failed", err);
  }
  if (!meta) return asset;

  const html = await asset.text();
  const headers = new Headers(asset.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("content-type", "text/html; charset=utf-8");
  /* per-URL head, so never let this be cached as one shared document */
  headers.set("cache-control", "public, max-age=0, must-revalidate");

  return new Response(request.method === "HEAD" ? null : injectSeo(html, meta, url.origin, env), {
    status: asset.status,
    headers,
  });
}

function robotsTxt(url: URL): Response {
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /admin",
    "Disallow: /admin/",
    "Disallow: /duck",
    "Disallow: /dashboard",
    "Disallow: /login",
    "Disallow: /create",
    "",
    `Sitemap: ${url.origin}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

async function sitemapXml(env: Env, url: URL): Promise<Response> {
  const origin = url.origin;
  let events: { loc: string; lastmod?: string }[] = [];
  try {
    await ensureSchema(env);
    const rows = await env.DB
      .prepare("SELECT id, created_at FROM events WHERE status = 'active' ORDER BY starts_at ASC")
      .all<{ id: string; created_at: string }>();
    events = rows.results.map((r) => ({
      loc: `${origin}/events/${r.id}`,
      lastmod: (r.created_at || "").slice(0, 10) || undefined,
    }));
  } catch (err) {
    console.error("sitemap event lookup failed", err);
  }

  const fixed: { loc: string; lastmod?: string }[] = [...STATIC_SITEMAP_PATHS, ...landingPaths()].map(
    (p) => ({ loc: `${origin}${p}` }),
  );
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...fixed, ...events]
  .map(
    (u) =>
      `  <url>\n    <loc>${htmlEscape(u.loc)}</loc>${
        u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""
      }\n  </url>`,
  )
  .join("\n")}
</urlset>
`;

  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=1800",
    },
  });
}

/* ---------------- router ---------------- */
async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith("/uploads/")) return serveUpload(env, path.slice("/uploads/".length));

  if (path === "/robots.txt") return robotsTxt(url);
  if (path === "/sitemap.xml") return sitemapXml(env, url);

  if (!path.startsWith("/api/")) return servePage(request, env);

  try {
    await ensureSchema(env);
  } catch (err) {
    console.error("schema init failed", err);
    return json({ error: "database unavailable" }, 500);
  }

  /* ---- GET /api/email/stop?t=<key>[&on=1]: one click from an email ---- */
  if (path === "/api/email/stop") {
    const origin = appOrigin(request, env);
    const token = (url.searchParams.get("t") ?? "").trim();
    const backOn = url.searchParams.get("on") === "1";
    if (!/^[a-f0-9]{32,64}$/.test(token))
      return emailStopPage({
        origin,
        heading: "This link is not valid",
        body: "The stop link is incomplete. Open your adda dashboard and turn plan emails off there.",
      });
    const row = await env.DB.prepare("SELECT sub FROM users WHERE email_token = ?")
      .bind(token)
      .first<{ sub: string }>();
    if (!row)
      return emailStopPage({
        origin,
        heading: "This link is not valid",
        body: "We could not find that key. Open your adda dashboard and change plan emails there.",
      });
    await env.DB.prepare("UPDATE users SET email_off = ? WHERE sub = ?")
      .bind(backOn ? 0 : 1, row.sub)
      .run();
    return emailStopPage({
      origin,
      heading: backOn ? "Plan emails are back on" : "You will not get these emails again",
      body: backOn
        ? "Organisers can email you about plans you join again. You can stop them from any email."
        : "We stopped every organiser email to this address. Plans and your account stay as they are.",
      undoHref: backOn ? undefined : `${origin}/api/email/stop?t=${token}&on=1`,
    });
  }

  let user: AppUser | null = null;
  try {
    user = await userFromFirebase(request);
  } catch (err) {
    console.error("firebase token rejected", err);
    return json({ error: "Your session expired — sign in again" }, 401);
  }
  if (!user) user = await auths.get(new URL(request.url).origin)?.getUser(request) ?? null;
  if (user) {
    await rememberUser(env, user);
    const access = await loadAccess(env, user.sub, user.email, user.emailVerified);
    user.role = access.role;
    user.verifiedStatus = access.verifiedStatus;
  }

  /* ---- GET /api/bootstrap ---- */
  if (path === "/api/bootstrap" && request.method === "GET") {
    const joinedRows = user
      ? await env.DB.prepare("SELECT event_id FROM joins WHERE user_sub = ?").bind(user.sub).all<{ event_id: string }>()
      : null;
    const joined = joinedRows ? joinedRows.results.map((r) => r.event_id) : [];
    const events = await listEvents(env, user, new Set(joined));
    /* real counts only — no simulated activity anywhere public */
    const statsRow = await env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM events WHERE status = 'active') AS events,
         (SELECT COUNT(*) FROM joins) AS joins,
         (SELECT COUNT(*) FROM joins WHERE joined_at >= datetime('now', '-7 days')) AS joins_week,
         (SELECT COUNT(*) FROM events WHERE promo_started_at IS NOT NULL AND status = 'active') AS featured`,
    ).first<{ events: number; joins: number; joins_week: number; featured: number }>();
    return json({
      events,
      user: user ?? null,
      joined,
      stats: {
        events: Number(statsRow?.events ?? 0),
        joins: Number(statsRow?.joins ?? 0),
        joinsThisWeek: Number(statsRow?.joins_week ?? 0),
        featured: Number(statsRow?.featured ?? 0),
      },
    });
  }

  /* ---- GET /api/banners: whatever occupies the hero ad slot (public) ---- */
  if (path === "/api/banners" && request.method === "GET") {
    const rows = await env.DB.prepare(
      `SELECT id, kind, title, subtitle, cta_label, cta_url, image, image_w, image_h, ends_at, created_at
       FROM banners
       WHERE active = 1 AND (ends_at IS NULL OR ends_at > datetime('now'))
       ORDER BY created_at DESC LIMIT 5`,
    ).all<Record<string, unknown>>();
    return json({ banners: rows.results });
  }

  /* ---- POST /api/events/:id/track: real reach numbers (public, same-origin) ---- */
  const trackMatch = path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,40})\/track$/);
  if (trackMatch && request.method === "POST") {
    if (!sameOrigin(request, env)) return new Response(null, { status: 403 });
    const kind = String(
      ((await request.json().catch(() => null)) as { kind?: string } | null)?.kind ?? "",
    );
    if (kind !== "view" && kind !== "click" && kind !== "register_click")
      return json({ error: "Unknown tracking event" }, 400);
    const plan = await getEvent(env, trackMatch[1]!);
    if (!plan) return json({ error: "Plan not found" }, 404);
    /* fixed whitelist above, so the column name is safe to inline */
    const column = kind === "view" ? "views" : kind === "click" ? "clicks" : "register_clicks";
    await env.DB.prepare(
      `INSERT INTO event_metrics (event_id, ${column}) VALUES (?, 1)
       ON CONFLICT(event_id) DO UPDATE SET ${column} = ${column} + 1`,
    )
      .bind(plan.id)
      .run();
    /* a boosted plan's delivery numbers are these same real events */
    if (plan.promo_tier && plan.promo_started_at !== null) {
      if (kind === "view")
        await env.DB.prepare(
          "UPDATE events SET promo_impressions = COALESCE(promo_impressions, 0) + 1 WHERE id = ?",
        )
          .bind(plan.id)
          .run();
      if (kind === "click")
        await env.DB.prepare(
          "UPDATE events SET promo_clicks = COALESCE(promo_clicks, 0) + 1 WHERE id = ?",
        )
          .bind(plan.id)
          .run();
    }
    return json({ ok: true });
  }

  /* ---- feedback: reading is public, posting works signed-in or by name ---- */
  if (path === "/api/feedback" && request.method === "GET") {
    const rows = await env.DB
      .prepare("SELECT name, rating, message, created_at FROM feedback ORDER BY created_at DESC, id DESC LIMIT 12")
      .all<{ name: string; rating: number; message: string; created_at: string }>();
    const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM feedback").first<{ n: number }>();
    return json({ feedback: rows.results, total: Number(total?.n ?? 0) });
  }

  if (path === "/api/feedback" && request.method === "POST") {
    if (!sameOrigin(request, env)) return new Response(null, { status: 403 });
    const body = (await request.json().catch(() => null)) as
      | { message?: string; rating?: number; name?: string }
      | null;
    const message = String(body?.message ?? "").trim().slice(0, 600);
    if (message.length < 5) return json({ error: "Tell us a little more — 5 characters minimum" }, 400);
    const rating = Math.min(5, Math.max(1, Math.trunc(Number(body?.rating) || 5)));
    const name = user ? displayName(user) : String(body?.name ?? "").trim().slice(0, 40);
    if (!name) return json({ error: "Add your name so we know who to thank" }, 400);
    const limitKey = `feedback:${user?.sub ?? request.headers.get("CF-Connecting-IP") ?? "anon"}`;
    if (!(await underRateLimit(env, limitKey, 5, 3600_000)))
      return json({ error: "You've sent several notes this hour — give us a moment to read them" }, 429);
    const id = crypto.randomUUID().slice(0, 10);
    await env.DB.prepare("INSERT INTO feedback (id, user_sub, name, rating, message) VALUES (?,?,?,?,?)")
      .bind(id, user?.sub ?? null, name, rating, message)
      .run();
    return json({ ok: true, id }, 201);
  }

  if (!user)
    return json({ error: "Sign in required" }, 401);

  if (!sameOrigin(request, env) && request.method !== "GET")
    return new Response(null, { status: 403 });

  /* ---- POST /api/events ---- */
  if (path === "/api/events" && request.method === "POST") {
    const draft = (await request.json().catch(() => null)) as
      | (Partial<AppEvent> & {
          title?: string;
          blurb?: string;
          venueNote?: string;
          venueExact?: boolean;
          safety?: Record<string, boolean>;
        })
      | null;
    if (!draft?.title || draft.title.trim().length < 3)
      return json({ error: "A title of at least 3 characters is required" }, 400);
    if (!draft.blurb || draft.blurb.trim().length < 10)
      return json({ error: "Add a one-liner of at least 10 characters" }, 400);

    const city = String(draft.city ?? "Chandigarh");
    const lat = Number(draft.lat);
    const lng = Number(draft.lng);
    if (!pinIsPlausible(city, lat, lng))
      return json({ error: "Drop the pin on the map near the venue, then try again" }, 400);

    const rawStart = String(draft.startsAt ?? "");
    const startMs = Date.parse(rawStart);
    if (!Number.isFinite(startMs))
      return json({ error: "Pick a real date and time for the plan" }, 400);
    if (startMs < Date.now() - 10 * 60_000)
      return json({ error: "That date is already in the past — pick a future date" }, 400);
    if (startMs > Date.now() + MAX_LEAD_MS)
      return json({ error: "Plans can be scheduled up to a year ahead" }, 400);

    const id = crypto.randomUUID().slice(0, 8);
    const name = displayName(user);
    const startsAt = new Date(startMs).toISOString();
    const capacity = Math.min(999, Math.max(2, Math.trunc(Number(draft.capacity) || 30)));
    const price = Math.min(200_000, Math.max(0, Math.trunc(Number(draft.price) || 0)));
    const vibes = Array.isArray(draft.vibes) ? draft.vibes.slice(0, 4).map((v) => String(v).slice(0, 30)) : [];
    const cover = cleanCover(draft.cover);
    const photos = cleanPhotos(draft.photos);
    /* a brand-new organiser is never verified until an admin approves them */
    const hostVerified = user.verifiedStatus === "verified" ? 1 : 0;
    const venueNote = String(draft.venueNote ?? "").trim().slice(0, 160);
    const safety = JSON.stringify(cleanSafety(draft.safety));

    await env.DB.prepare(
      `INSERT INTO events (id,title,category,city,area,lat,lng,starts_at,host_sub,host_name,host_initials,host_color,host_verified,
        price,capacity,attendees,reactions,vibes,blurb,about,emoji,gradient,route,live,going,cover,photos,
        status,venue_note,venue_exact,safety,terms)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,?,?,?,?,?,?,1,'[]',?,?,'active',?,?,?,?)`,
    )
      .bind(
        id,
        String(draft.title).slice(0, 60),
        String(draft.category ?? "Event"),
        city,
        String(draft.area ?? "").slice(0, 60),
        lat,
        lng,
        startsAt,
        user.sub,
        name,
        initialsOf(name),
        colorFor(user.sub),
        hostVerified,
        price,
        capacity,
        JSON.stringify(vibes.length ? vibes : ["new faces welcome"]),
        String(draft.blurb).slice(0, 180),
        JSON.stringify([String(draft.blurb).slice(0, 180)]),
        String(draft.emoji ?? "🎉").slice(0, 8),
        JSON.stringify(Array.isArray(draft.gradient) ? draft.gradient.slice(0, 2) : ["#6C2BFF", "#FF4FD8"]),
        null, /* route — no convoy path for user-created plans */
        cover,
        JSON.stringify(photos),
        venueNote || null,
        draft.venueExact ? 1 : 0,
        safety,
        String(draft.terms ?? "").trim().slice(0, 1200) || null,
      )
      .run();

    await audit(env, user.sub, "event.create", id, `${draft.title}`);
    const row = await getEvent(env, id);
    if (!row) return json({ error: "Could not create the plan" }, 500);
    return json({ event: rowToEvent(row, audienceOf(row, user, true)) }, 201);
  }

  /* ---- POST /api/events/:id/edit | /cancel | /complete (host only) ---- */
  if (/^\/api\/events\/[A-Za-z0-9_-]{1,40}\/(edit|cancel|complete)$/.test(path) && request.method === "POST") {
    const [, id, action] = path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,40})\/(edit|cancel|complete)$/)!;
    const row = await getEvent(env, id!);
    if (!row) return json({ error: "Plan not found" }, 404);
    if (row.host_sub !== user.sub && user.role !== "admin")
      return json({ error: "Only the organiser can change this plan" }, 403);

    if (action === "cancel" || action === "complete") {
      const reason = String(
        ((await request.json().catch(() => null)) as { reason?: string } | null)?.reason ?? "",
      )
        .trim()
        .slice(0, 200);
      if (action === "cancel") {
        await env.DB.prepare(
          "UPDATE events SET status = 'cancelled', cancelled_at = datetime('now'), cancelled_reason = ? WHERE id = ?",
        )
          .bind(reason || null, id)
          .run();
        await notifyAttendees(
          env,
          id!,
          "cancelled",
          reason ? `This plan was cancelled: ${reason}` : "This plan was cancelled by the organiser.",
          user.sub,
        );
      } else {
        await env.DB.prepare("UPDATE events SET status = 'completed' WHERE id = ?").bind(id).run();
        await notifyAttendees(env, id!, "completed", "This plan has wrapped. Thanks for coming out!", user.sub);
      }
      await audit(env, user.sub, `event.${action}`, id!, reason);
      const fresh = await getEvent(env, id!);
      return json({ event: fresh ? rowToEvent(fresh, audienceOf(fresh, user, true)) : null });
    }

    /* edit */
    const patch = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!patch) return json({ error: "Nothing to update" }, 400);
    const sets: string[] = [];
    const values: unknown[] = [];
    const push = (sql: string, value: unknown) => {
      sets.push(sql);
      values.push(value);
    };

    if (typeof patch.title === "string") {
      const t = patch.title.trim().slice(0, 60);
      if (t.length < 3) return json({ error: "A title of at least 3 characters is required" }, 400);
      push("title = ?", t);
    }
    if (typeof patch.blurb === "string") {
      const b = patch.blurb.trim().slice(0, 180);
      if (b.length < 10) return json({ error: "Add a one-liner of at least 10 characters" }, 400);
      push("blurb = ?", b);
      push("about = ?", JSON.stringify([b]));
    }
    if (typeof patch.startsAt === "string") {
      const ms = Date.parse(patch.startsAt);
      if (!Number.isFinite(ms)) return json({ error: "Pick a real date and time" }, 400);
      if (ms > Date.now() + MAX_LEAD_MS) return json({ error: "Plans can be scheduled up to a year ahead" }, 400);
      push("starts_at = ?", new Date(ms).toISOString());
    }
    if (patch.capacity !== undefined) {
      const cap = Math.min(999, Math.max(2, Math.trunc(Number(patch.capacity) || row.capacity)));
      if (cap < row.attendees)
        return json({ error: `${row.attendees} people already joined — capacity can't drop below that` }, 400);
      push("capacity = ?", cap);
    }
    if (patch.price !== undefined) push("price = ?", Math.min(200_000, Math.max(0, Math.trunc(Number(patch.price) || 0))));
    if (typeof patch.area === "string") push("area = ?", patch.area.trim().slice(0, 60));
    if (typeof patch.venueNote === "string") push("venue_note = ?", patch.venueNote.trim().slice(0, 160) || null);
    if (typeof patch.terms === "string") push("terms = ?", patch.terms.trim().slice(0, 1200) || null);
    if (patch.venueExact !== undefined) push("venue_exact = ?", patch.venueExact ? 1 : 0);
    if (patch.safety !== undefined) push("safety = ?", JSON.stringify(cleanSafety(patch.safety)));
    if (patch.cover !== undefined) push("cover = ?", cleanCover(patch.cover));
    if (patch.photos !== undefined) push("photos = ?", JSON.stringify(cleanPhotos(patch.photos)));
    if (patch.lat !== undefined || patch.lng !== undefined) {
      const lat = Number(patch.lat ?? row.lat);
      const lng = Number(patch.lng ?? row.lng);
      if (!pinIsPlausible(row.city, lat, lng))
        return json({ error: "Drop the pin on the map near the venue, then try again" }, 400);
      push("lat = ?", lat);
      push("lng = ?", lng);
    }
    if (!sets.length) return json({ error: "Nothing to update" }, 400);

    values.push(id);
    await env.DB.prepare(`UPDATE events SET ${sets.join(", ")} WHERE id = ?`).bind(...values).run();
    await audit(env, user.sub, "event.edit", id!, sets.join("; "));
    await notifyAttendees(env, id!, "updated", "The organiser updated this plan — check the details.", user.sub);
    const fresh = await getEvent(env, id!);
    return json({ event: fresh ? rowToEvent(fresh, audienceOf(fresh, user, true)) : null });
  }

  /* ---- POST /api/events/:id/ig-reach (host only): reach from Instagram insights ---- */
  const reachMatch = path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,40})\/ig-reach$/);
  if (reachMatch && request.method === "POST") {
    const row = await getEvent(env, reachMatch[1]!);
    if (!row) return json({ error: "Plan not found" }, 404);
    if (row.host_sub !== user.sub && user.role !== "admin")
      return json({ error: "Only the organiser can record this" }, 403);
    const body = (await request.json().catch(() => null)) as { reach?: unknown } | null;
    const reach = Math.trunc(Number(body?.reach));
    if (!Number.isFinite(reach) || reach < 0 || reach > 100_000_000)
      return json({ error: "Enter a reach between 0 and 10 crore" }, 400);
    await env.DB.prepare(
      `INSERT INTO event_metrics (event_id, ig_reach)
       VALUES (?, ?)
       ON CONFLICT(event_id) DO UPDATE SET ig_reach = excluded.ig_reach`,
    )
      .bind(row.id, reach)
      .run();
    /* the report feed carries the stored number back to the client */
    return json({ ok: true, ig_reach: reach });
  }

  /* ---- POST /api/events/:id/notify-email: organiser writes to attendees ---- */
  const emailMatch = path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,40})\/notify-email$/);
  if (emailMatch && request.method === "POST") {
    const id = emailMatch[1]!;
    const row = await getEvent(env, id);
    if (!row) return json({ error: "Plan not found" }, 404);
    /* only the organiser of this plan, or a moderator */
    if (row.host_sub !== user.sub && user.role !== "admin")
      return json({ error: "Only the organiser can email this plan's attendees" }, 403);
    if (row.status !== "active") return json({ error: "This plan is closed" }, 409);
    if (!env.RESEND_API_KEY)
      return json({ error: "Email sending is not set up on this environment yet" }, 503);

    const body = (await request.json().catch(() => null)) as
      | { kind?: unknown; subject?: unknown; message?: unknown }
      | null;
    const kind = (NOTICE_KINDS as readonly string[]).includes(String(body?.kind))
      ? String(body?.kind)
      : "info";
    const subject = String(body?.subject ?? "").trim().slice(0, 80);
    const message = String(body?.message ?? "").trim().slice(0, 600);
    if (subject.length < 4) return json({ error: "Add a subject of at least 4 letters" }, 400);
    if (message.length < 10) return json({ error: "Add a message of at least 10 letters" }, 400);
    const blocked = noticeBlocker(`${subject}\n${message}`);
    if (blocked) return json({ error: blocked }, 400);

    /* who gets it: only people who registered, with an address their sign-in
       provider proved, who did not switch these emails off */
    const people = (
      await env.DB.prepare(
        `SELECT u.sub AS sub, u.email AS email, u.email_token AS token FROM joins j
         JOIN users u ON u.sub = j.user_sub
         WHERE j.event_id = ? AND u.email IS NOT NULL AND u.email <> ''
           AND u.email_ok = 1 AND u.email_off = 0
         ORDER BY j.joined_at ASC LIMIT 400`,
      )
        .bind(id)
        .all<{ sub: string; email: string; token: string | null }>()
    ).results;
    if (people.length === 0)
      return json({ error: "No attendee has a confirmed email yet, so nothing was sent" }, 409);

    /* every stop link needs its own random key; make one the first time */
    for (const p of people) {
      if (p.token) continue;
      p.token = newEmailToken();
      await env.DB.prepare("UPDATE users SET email_token = ? WHERE sub = ?")
        .bind(p.token, p.sub)
        .run();
    }

    /* one copy of the same notice at a time */
    const hash = hashText(`${id}|${subject}|${message}`.toLowerCase());
    const same = await env.DB.prepare(
      "SELECT 1 AS ok FROM event_email_sends WHERE event_id = ? AND body_hash = ? AND created_at >= datetime('now','-10 minutes')",
    )
      .bind(id, hash)
      .first<{ ok: number }>();
    if (same) return json({ error: "You just sent this — change it before sending again" }, 409);

    /* spam guard: few emails per plan, a daily ceiling per organiser */
    if (!(await underRateLimit(env, `mail:hour:${id}`, 3, 3600_000)))
      return json({ error: "Too many emails for this plan — try again in an hour" }, 429);
    if (!(await underRateLimit(env, `mail:day:${id}`, 6, 86_400_000)))
      return json({ error: "This plan has used its 6 emails for today" }, 429);
    if (!(await underRateLimit(env, `mail:user:${user.sub}`, 15, 86_400_000)))
      return json({ error: "You have sent your daily limit of organiser emails" }, 429);

    const when = new Date(row.starts_at).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    });
    const origin = appOrigin(request, env);
    const link = `${origin}/events/${id}`;
    const mailFor = (token: string) =>
      `Hi,\n\n${message}\n\n` +
      `Plan: ${row.title}\n` +
      `When: ${when}\n` +
      `Details: ${link}\n\n` +
      `You get this email because you registered for this plan on adda.\n` +
      `Stop these emails with one click: ${origin}/api/email/stop?t=${token}\n` +
      `You can turn plan emails back on at any time in your dashboard.`;
    const emailSubject = `${subject} — ${row.title}`;

    let sent = 0;
    let skipped = 0;
    for (const p of people) {
      if (await sendOneEmail(env, p.email, emailSubject, mailFor(p.token!))) sent++;
      else skipped++;
      /* small gap keeps us inside the provider's per-second limit */
      await new Promise((r) => setTimeout(r, 60));
    }

    await env.DB.prepare(
      `INSERT INTO event_email_sends (id, event_id, subject, body_hash, kind, sent, skipped, sent_by)
       VALUES (?,?,?,?,?,?,?,?)`,
    )
      .bind(crypto.randomUUID().slice(0, 10), id, subject, hash, kind, sent, skipped, user.sub)
      .run();
    /* the same note shows on every attendee's dashboard */
    await notifyAttendees(env, id, kind, subject, user.sub);
    await audit(env, user.sub, "event.email", id, `${kind} · ${sent} sent · ${skipped} failed`);
    return json({ sent, skipped, total: people.length }, 201);
  }

  /* ---- event-scoped routes ---- */
  const eventMatch = path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,40})(\/join|\/leave|\/messages)?$/);
  if (eventMatch) {
    const id = eventMatch[1]!;
    const sub = eventMatch[2];
    const row = await getEvent(env, id);
    if (!row) return json({ error: "Plan not found" }, 404);

    /* POST join / leave */
    if ((sub === "/join" || sub === "/leave") && request.method === "POST") {
      const already = await env.DB
        .prepare("SELECT 1 AS ok FROM joins WHERE event_id = ? AND user_sub = ?")
        .bind(id, user.sub)
        .first<{ ok: number }>();

      if (sub === "/join") {
        /* Seat allocation is one atomic statement: the insert only happens when
           a seat is still free, so two people racing for the last spot can't
           both win. Duplicate registration is stopped by the composite key. */
        await env.DB.batch([
          env.DB.prepare(
            `INSERT OR IGNORE INTO joins (event_id, user_sub)
             SELECT ?, ? WHERE EXISTS (
               SELECT 1 FROM events e
               WHERE e.id = ? AND e.status = 'active'
                 AND (SELECT COUNT(*) FROM joins j WHERE j.event_id = e.id) < e.capacity
             )`,
          ).bind(id, user.sub, id),
          env.DB.prepare(
            "UPDATE events SET attendees = (SELECT COUNT(*) FROM joins j WHERE j.event_id = events.id) WHERE id = ?",
          ).bind(id),
        ]);

        const joinedNow = await isMember(env, id, user.sub);
        if (!joinedNow) {
          const fresh = await getEvent(env, id);
          if (fresh && fresh.status !== "active")
            return json({ error: "This plan is no longer accepting registrations" }, 409);
          return json({ error: "This plan is full" }, 409);
        }
      } else if (already) {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM joins WHERE event_id = ? AND user_sub = ?").bind(id, user.sub),
          env.DB.prepare(
            "UPDATE events SET attendees = (SELECT COUNT(*) FROM joins j WHERE j.event_id = events.id) WHERE id = ?",
          ).bind(id),
        ]);
      }
      const updated = await getEvent(env, id);
      /* a leave response must not hand back the venue (or roster) the viewer just gave up */
      const audience = audienceOf(updated ?? row, user, await isMember(env, id, user.sub));
      return json({ event: updated ? rowToEvent(updated, audience) : null });
    }

    /* GET/POST chat */
    if (sub === "/messages") {
      const member = await isMember(env, id, user.sub);
      if (!member) return json({ error: "Join this plan to unlock the chat" }, 403);

      if (request.method === "GET") {
        const after = Number(url.searchParams.get("after") ?? 0) || 0;
        const rows = await env.DB
          .prepare("SELECT * FROM chat_messages WHERE event_id = ? AND id > ? ORDER BY id ASC LIMIT 80")
          .bind(id, after)
          .all<ChatRow>();
        return json({ messages: rows.results });
      }

      if (request.method === "POST") {
        if (!(await underRateLimit(env, `chat:${user.sub}`, 30, 60_000)))
          return json({ error: "Slow down a second — too many messages" }, 429);
        const body = ((await request.json().catch(() => null)) as { body?: string } | null)?.body ?? "";
        const trimmed = body.trim().slice(0, 400);
        if (!trimmed) return json({ error: "Message cannot be empty" }, 400);
        const name = displayName(user);
        const saved = await env.DB
          .prepare(
            "INSERT INTO chat_messages (event_id, user_sub, author_name, author_color, body) VALUES (?,?,?,?,?) RETURNING *",
          )
          .bind(id, user.sub, name, colorFor(user.sub), trimmed)
          .first<ChatRow>();
        if (!saved) return json({ error: "Could not save message" }, 500);
        try {
          await publishRealtime(env, { room: `event:${id}`, event: "message", data: saved });
        } catch (err) {
          console.error("realtime publish failed", err);
        }
        return json({ message: saved }, 201);
      }
    }
  }

  /* ---- chat moderation: report a message, or host removes it ---- */
  const msgMatch = path.match(/^\/api\/events\/([A-Za-z0-9_-]{1,40})\/messages\/(\d{1,12})\/(report|delete)$/);
  if (msgMatch && request.method === "POST") {
    const [, eventId, rawId, action] = msgMatch;
    const messageRow = await env.DB.prepare("SELECT * FROM chat_messages WHERE id = ? AND event_id = ?")
      .bind(Number(rawId), eventId)
      .first<ChatRow>();
    if (!messageRow) return json({ error: "Message not found" }, 404);

    if (action === "report") {
      if (!(await isMember(env, eventId!, user.sub)))
        return json({ error: "Only people in this plan can report its chat" }, 403);
      if (!(await underRateLimit(env, `report:${user.sub}`, 10, 3600_000)))
        return json({ error: "You've filed several reports this hour — contact support instead" }, 429);
      await env.DB.prepare(
        `INSERT INTO incident_reports (id, event_id, user_sub, reporter_name, category, severity, message, anonymous, status)
         VALUES (?,?,?,?, 'chat', 'medium', ?, 1, 'open')`,
      )
        .bind(
          crypto.randomUUID().slice(0, 10),
          eventId,
          user.sub,
          "Anonymous",
          `Chat message #${rawId} by ${messageRow.author_name}: ${messageRow.body.slice(0, 200)}`,
        )
        .run();
      await audit(env, user.sub, "chat.report", `${eventId}#${rawId}`);
      return json({ ok: true }, 201);
    }

    /* delete — the organiser or an admin only */
    const eventRow = await getEvent(env, eventId!);
    if (!eventRow) return json({ error: "Plan not found" }, 404);
    if (eventRow.host_sub !== user.sub && user.role !== "admin")
      return json({ error: "Only the organiser can remove messages" }, 403);
    await env.DB.prepare("UPDATE chat_messages SET body = '[removed by the organiser]' WHERE id = ?")
      .bind(Number(rawId))
      .run();
    await audit(env, user.sub, "chat.delete", `${eventId}#${rawId}`);
    return json({ ok: true });
  }

  /* ---- confidential incident reports ---- */
  if (path === "/api/incidents" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as
      | {
          eventId?: string;
          category?: string;
          severity?: string;
          message?: string;
          contact?: string;
          anonymous?: boolean;
          lat?: number;
          lng?: number;
        }
      | null;
    const message = String(body?.message ?? "").trim().slice(0, 800);
    if (message.length < 10)
      return json({ error: "Describe what happened in at least 10 characters" }, 400);
    const eventRow = await getEvent(env, String(body?.eventId ?? ""));
    if (!eventRow) return json({ error: "Plan not found" }, 404);
    const allowed = ["harassment", "safety", "theft", "medical", "crowd", "other", "chat"];
    const category = allowed.includes(String(body?.category)) ? String(body?.category) : "other";
    const severity = ["low", "medium", "high"].includes(String(body?.severity))
      ? String(body?.severity)
      : "medium";
    if (!(await underRateLimit(env, `incident:${user.sub}`, 10, 3600_000)))
      return json({ error: "You've filed several reports this hour — call 112 if it's urgent" }, 429);
    const anonymous = body?.anonymous !== false;
    const id = crypto.randomUUID().slice(0, 10);
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    await env.DB.prepare(
      `INSERT INTO incident_reports (id, event_id, user_sub, reporter_name, category, severity, message, contact, anonymous, lat, lng)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    )
      .bind(
        id,
        eventRow.id,
        user.sub,
        anonymous ? "Anonymous" : displayName(user),
        category,
        severity,
        message,
        String(body?.contact ?? "").trim().slice(0, 80) || null,
        anonymous ? 1 : 0,
        Number.isFinite(lat) ? lat : null,
        Number.isFinite(lng) ? lng : null,
      )
      .run();
    await audit(env, user.sub, "incident.create", eventRow.id, category);
    return json({ ok: true, id }, 201);
  }

  /* ---- organiser verification request ---- */
  if (path === "/api/verify/request" && request.method === "POST") {
    const message = String(
      ((await request.json().catch(() => null)) as { message?: string } | null)?.message ?? "",
    )
      .trim()
      .slice(0, 600);
    if (message.length < 20)
      return json({ error: "Tell us how you organise and where we can check you (20+ characters)" }, 400);
    if (user.verifiedStatus === "verified") return json({ error: "You're already verified" }, 400);
    if (user.verifiedStatus === "pending")
      return json({ error: "Your request is already with the review team" }, 409);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO organiser_verifications (id, user_sub, message) VALUES (?,?,?)",
      ).bind(crypto.randomUUID().slice(0, 10), user.sub, message),
      env.DB.prepare(
        "UPDATE users SET verified_status = 'pending', verification_requested_at = datetime('now') WHERE sub = ?",
      ).bind(user.sub),
    ]);
    await audit(env, user.sub, "verify.request", user.sub);
    return json({ ok: true, verifiedStatus: "pending" }, 201);
  }

  /* ---- POST /api/admin/claim: the code from an existing moderator gives this
     signed-in account the admin role. Use this when the allowlist cannot
     vouch for the address (another email, another sign-in method). ---- */
  if (path === "/api/admin/claim" && request.method === "POST") {
    const code = String(
      ((await request.json().catch(() => null)) as { code?: string } | null)?.code ?? "",
    )
      .trim()
      .toLowerCase();
    const expected = (env.MOD_CODE ?? "").trim().toLowerCase();
    if (!expected) return json({ error: "This site has no moderator code set" }, 503);
    if (!code || code !== expected) {
      await audit(env, user.sub, "admin.claim.failed", user.sub);
      return json({ error: "That code is wrong" }, 403);
    }
    await env.DB.prepare(
      `INSERT INTO users (sub, name, email, picture, role, updated_at) VALUES (?,?,?,?, 'admin', datetime('now'))
       ON CONFLICT(sub) DO UPDATE SET role = 'admin', updated_at = datetime('now')`,
    )
      .bind(user.sub, displayName(user), user.email ?? null, user.picture ?? null)
      .run();
    await audit(env, user.sub, "admin.claim", user.sub, user.email ?? undefined);
    return json({ ok: true, role: "admin" });
  }

  /* ---- admin only: moderation console ---- */
  if (path.startsWith("/api/admin/")) {
    if (user.role !== "admin") return json({ error: "Admins only" }, 403);

    if (path === "/api/admin/overview" && request.method === "GET") {
      const [verifications, incidents, feedback, banners, comments, organisers, plans, stats] = await Promise.all([
        env.DB.prepare(
          `SELECT v.id, v.user_sub, v.message, v.status, v.created_at, u.name, u.email
           FROM organiser_verifications v LEFT JOIN users u ON u.sub = v.user_sub
           ORDER BY (v.status = 'pending') DESC, v.created_at DESC LIMIT 60`,
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT i.*, e.title AS event_title FROM incident_reports i
           LEFT JOIN events e ON e.id = i.event_id
           ORDER BY (i.status = 'open') DESC, i.created_at DESC LIMIT 80`,
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          "SELECT id, name, rating, message, created_at FROM feedback ORDER BY created_at DESC LIMIT 80",
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          "SELECT id, kind, title, subtitle, cta_label, cta_url, image, image_w, image_h, active, ends_at, created_at FROM banners ORDER BY active DESC, created_at DESC LIMIT 40",
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT m.id, m.event_id, m.author_name, m.user_sub, m.body, m.created_at, e.title AS event_title
           FROM chat_messages m LEFT JOIN events e ON e.id = m.event_id
           ORDER BY m.id DESC LIMIT 60`,
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT e.host_sub AS sub,
                  MAX(e.host_name) AS name,
                  MAX(u.email) AS email,
                  MAX(u.verified_status) AS verified_status,
                  COUNT(*) AS plans,
                  SUM(CASE WHEN e.status = 'active' THEN 1 ELSE 0 END) AS active_plans,
                  SUM(e.attendees) AS attendees,
                  MAX(e.starts_at) AS last_plan_at
           FROM events e LEFT JOIN users u ON u.sub = e.host_sub
           WHERE e.host_sub IS NOT NULL
           GROUP BY e.host_sub
           ORDER BY plans DESC, name ASC LIMIT 100`,
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT e.id, e.title, e.host_name, e.starts_at, e.attendees, e.capacity, e.status,
                  COALESCE(m.views, 0) AS views,
                  COALESCE(m.clicks, 0) AS clicks,
                  COALESCE(m.register_clicks, 0) AS register_clicks
           FROM events e LEFT JOIN event_metrics m ON m.event_id = e.id
           ORDER BY e.starts_at DESC LIMIT 200`,
        ).all<Record<string, unknown>>(),
        env.DB.prepare(
          `SELECT
             (SELECT COUNT(*) FROM events WHERE status = 'active') AS events,
             (SELECT COUNT(*) FROM joins) AS joins,
             (SELECT COUNT(*) FROM incident_reports WHERE status = 'open') AS open_incidents,
             (SELECT COUNT(*) FROM organiser_verifications WHERE status = 'pending') AS pending_verifications,
             (SELECT COUNT(*) FROM users) AS accounts,
             (SELECT COUNT(DISTINCT host_sub) FROM events WHERE host_sub IS NOT NULL) AS organisers,
             (SELECT COUNT(*) FROM events) AS plans_total,
             (SELECT COUNT(*) FROM events WHERE created_at >= datetime('now', '-7 days')) AS plans_week,
             (SELECT COUNT(*) FROM joins WHERE joined_at >= datetime('now', '-7 days')) AS joins_week,
             (SELECT COUNT(*) FROM organiser_verifications) AS verification_requests,
             (SELECT COUNT(*) FROM incident_reports) AS reports_total,
             (SELECT COUNT(*) FROM events WHERE promo_tier IS NOT NULL AND status = 'active') AS promotions_running,
             COALESCE((SELECT SUM(views) FROM event_metrics), 0) AS views,
             COALESCE((SELECT SUM(clicks) FROM event_metrics), 0) AS clicks,
             COALESCE((SELECT SUM(register_clicks) FROM event_metrics), 0) AS register_clicks,
             COALESCE((SELECT SUM(ig_reach) FROM event_metrics), 0) AS ig_reach`,
        ).first<Record<string, number>>(),
      ]);
      return json({
        verifications: verifications.results,
        incidents: incidents.results,
        feedback: feedback.results,
        banners: banners.results,
        comments: comments.results,
        organisers: organisers.results,
        plans: plans.results,
        stats,
      });
    }

    if (path === "/api/admin/verify" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as
        | { requestId?: string; decision?: string; note?: string }
        | null;
      const decision = body?.decision === "verified" ? "verified" : "rejected";
      const req = await env.DB.prepare("SELECT * FROM organiser_verifications WHERE id = ?")
        .bind(String(body?.requestId ?? ""))
        .first<{ id: string; user_sub: string }>();
      if (!req) return json({ error: "Request not found" }, 404);
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE organiser_verifications SET status = ?, decided_at = datetime('now'), decided_by = ?, decision_note = ? WHERE id = ?",
        ).bind(decision, user.sub, String(body?.note ?? "").slice(0, 300) || null, req.id),
        env.DB.prepare(
          "UPDATE users SET verified_status = ?, verification_decided_at = datetime('now'), verification_note = ? WHERE sub = ?",
        ).bind(decision, String(body?.note ?? "").slice(0, 300) || null, req.user_sub),
        env.DB.prepare("UPDATE events SET host_verified = ? WHERE host_sub = ?").bind(
          decision === "verified" ? 1 : 0,
          req.user_sub,
        ),
      ]);
      await audit(env, user.sub, `verify.${decision}`, req.user_sub);
      return json({ ok: true });
    }

    /* ---- hero banners: create, pause/resume, delete ---- */
    if (path === "/api/admin/banner" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as
        | {
            action?: string;
            id?: string;
            kind?: string;
            title?: string;
            subtitle?: string;
            ctaLabel?: string;
            ctaUrl?: string;
            image?: string;
            imageWidth?: number;
            imageHeight?: number;
            endsAt?: string;
          }
        | null;
      const action = String(body?.action ?? "create");

      if (action === "delete" || action === "toggle") {
        const id = String(body?.id ?? "");
        if (!id) return json({ error: "Banner id required" }, 400);
        const row = await env.DB.prepare("SELECT id, active FROM banners WHERE id = ?")
          .bind(id)
          .first<{ id: string; active: number }>();
        if (!row) return json({ error: "Banner not found" }, 404);
        if (action === "delete") {
          await env.DB.prepare("DELETE FROM banners WHERE id = ?").bind(id).run();
          await audit(env, user.sub, "banner.delete", id);
        } else {
          const next = row.active ? 0 : 1;
          await env.DB.prepare("UPDATE banners SET active = ? WHERE id = ?").bind(next, id).run();
          await audit(env, user.sub, "banner.toggle", id, next ? "active" : "paused");
        }
        return json({ ok: true });
      }

      if (action !== "create") return json({ error: "Unknown action" }, 400);
      const kind = ["sale", "occasion", "festival", "notice"].includes(String(body?.kind))
        ? String(body?.kind)
        : "sale";
      const title = String(body?.title ?? "").trim().slice(0, 80);
      if (title.length < 3) return json({ error: "Give the banner a headline of at least 3 characters" }, 400);
      const subtitle = String(body?.subtitle ?? "").trim().slice(0, 160);
      const ctaLabel = String(body?.ctaLabel ?? "").trim().slice(0, 28) || "Know more";
      const ctaUrl = String(body?.ctaUrl ?? "").trim().slice(0, 300) || "/";
      /* only internal paths or real https links — never javascript: or data: */
      if (!ctaUrl.startsWith("/") && !/^https:\/\/\S+$/i.test(ctaUrl))
        return json({ error: "The link must start with / (a page here) or https://" }, 400);
      /* banner picture: an uploaded /uploads/… file or an https link, plus a
         custom pixel size. 0 means "let the hero slot decide". */
      const image = cleanCover(body?.image);
      const imageW = image ? Math.min(900, Math.max(0, Math.trunc(Number(body?.imageWidth) || 0))) : 0;
      const imageH = image ? Math.min(600, Math.max(0, Math.trunc(Number(body?.imageHeight) || 0))) : 0;
      let endsAt: string | null = null;
      if (body?.endsAt) {
        const ms = Date.parse(String(body.endsAt));
        if (!Number.isFinite(ms)) return json({ error: "That end date isn't a real date" }, 400);
        endsAt = new Date(ms).toISOString();
      }
      const id = crypto.randomUUID().slice(0, 10);
      await env.DB.prepare(
        `INSERT INTO banners (id, kind, title, subtitle, cta_label, cta_url, image, image_w, image_h, active, ends_at, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,1,?,?)`,
      )
        .bind(id, kind, title, subtitle, ctaLabel, ctaUrl, image, imageW, imageH, endsAt, user.sub)
        .run();
      await audit(env, user.sub, "banner.create", id, `${kind}: ${title}`);
      return json({ ok: true, id }, 201);
    }

    if (path === "/api/admin/incident" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as
        | { id?: string; status?: string }
        | null;
      const status = ["open", "acknowledged", "resolved"].includes(String(body?.status))
        ? String(body?.status)
        : "acknowledged";
      if (!body?.id) return json({ error: "Report id required" }, 400);
      await env.DB.prepare(
        "UPDATE incident_reports SET status = ?, resolved_at = CASE WHEN ? = 'resolved' THEN datetime('now') ELSE resolved_at END WHERE id = ?",
      )
        .bind(status, status, body.id)
        .run();
      await audit(env, user.sub, "incident.status", body.id, status);
      return json({ ok: true });
    }

    /* ---- write on the wall: delete any chat comment ---- */
    if (path === "/api/admin/comment" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as { id?: number } | null;
      const id = Math.trunc(Number(body?.id));
      if (!Number.isFinite(id) || id <= 0) return json({ error: "Comment id required" }, 400);
      const row = await env.DB.prepare("SELECT id, event_id, body FROM chat_messages WHERE id = ?")
        .bind(id)
        .first<{ id: number; event_id: string; body: string }>();
      if (!row) return json({ error: "Comment not found" }, 404);
      const removedBody = "[removed by a moderator]";
      await env.DB.prepare("UPDATE chat_messages SET body = ? WHERE id = ?")
        .bind(removedBody, id)
        .run();
      await audit(env, user.sub, "chat.delete", `${row.event_id}#${row.id}`, row.body.slice(0, 120));
      /* push the redaction into the open chat panel so viewers don't need a reload */
      try {
        await publishRealtime(env, {
          room: `event:${row.event_id}`,
          event: "delete",
          data: { id: row.id, event_id: row.event_id, body: removedBody },
        });
      } catch (err) {
        console.error("realtime publish failed", err);
      }
      return json({ ok: true });
    }

    /* ---- feedback: delete a note after reading it ---- */
    if (path === "/api/admin/feedback" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as { id?: string } | null;
      const id = String(body?.id ?? "").trim();
      if (!id) return json({ error: "Feedback id required" }, 400);
      const row = await env.DB.prepare("SELECT id, name, message FROM feedback WHERE id = ?")
        .bind(id)
        .first<{ id: string; name: string; message: string }>();
      if (!row) return json({ error: "Feedback not found" }, 404);
      await env.DB.prepare("DELETE FROM feedback WHERE id = ?").bind(id).run();
      await audit(env, user.sub, "feedback.delete", id, `${row.name}: ${row.message}`.slice(0, 120));
      return json({ ok: true });
    }

    /* ---- organisers: rename, verify / unverify, remove ---- */
    if (path === "/api/admin/organiser" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as
        | { sub?: string; action?: string; name?: string; verified?: boolean }
        | null;
      const sub = String(body?.sub ?? "").trim();
      if (!sub) return json({ error: "Organiser id required" }, 400);
      const hosted = (
        await env.DB.prepare("SELECT id FROM events WHERE host_sub = ?").bind(sub).all<{ id: string }>()
      ).results;
      if (!hosted.length) return json({ error: "Organiser not found" }, 404);

      if (body?.action === "delete") {
        const ids = hosted.map((r) => r.id);
        const ph = ids.map(() => "?").join(",");
        await env.DB.batch([
          env.DB.prepare(`DELETE FROM chat_messages WHERE event_id IN (${ph})`).bind(...ids),
          env.DB.prepare(`DELETE FROM joins WHERE event_id IN (${ph})`).bind(...ids),
          env.DB.prepare(`DELETE FROM event_notifications WHERE event_id IN (${ph})`).bind(...ids),
          env.DB.prepare(`DELETE FROM incident_reports WHERE event_id IN (${ph})`).bind(...ids),
          env.DB.prepare(`DELETE FROM event_metrics WHERE event_id IN (${ph})`).bind(...ids),
          env.DB.prepare(`DELETE FROM events WHERE id IN (${ph})`).bind(...ids),
          env.DB.prepare("DELETE FROM organiser_verifications WHERE user_sub = ?").bind(sub),
          env.DB.prepare("DELETE FROM users WHERE sub = ?").bind(sub),
        ]);
        await audit(env, user.sub, "organiser.delete", sub, `${ids.length} plans`);
        return json({ ok: true, deletedEvents: ids.length });
      }

      if (body?.action === "update") {
        const sets: string[] = [];
        const stmts: D1Bound[] = [];
        if (typeof body.name === "string") {
          const name = body.name.trim().slice(0, 60);
          if (name.length < 2) return json({ error: "Use at least 2 characters for the name" }, 400);
          stmts.push(
            env.DB.prepare("UPDATE events SET host_name = ?, host_initials = ? WHERE host_sub = ?").bind(
              name,
              initialsOf(name),
              sub,
            ),
          );
          stmts.push(env.DB.prepare("UPDATE users SET name = ?, updated_at = datetime('now') WHERE sub = ?").bind(name, sub));
          sets.push(`name=${name}`);
        }
        if (typeof body.verified === "boolean") {
          stmts.push(env.DB.prepare("UPDATE events SET host_verified = ? WHERE host_sub = ?").bind(body.verified ? 1 : 0, sub));
          stmts.push(
            env.DB.prepare("UPDATE users SET verified_status = ? WHERE sub = ?").bind(
              body.verified ? "verified" : "none",
              sub,
            ),
          );
          sets.push(`verified=${body.verified}`);
        }
        if (!stmts.length) return json({ error: "Nothing to update" }, 400);
        await env.DB.batch(stmts);
        await audit(env, user.sub, "organiser.update", sub, sets.join("; "));
        return json({ ok: true });
      }

      return json({ error: "Unknown action" }, 400);
    }

    /* ---- attendee list: admins can read the roster of any plan ---- */
    if (path === "/api/admin/attendees" && request.method === "POST") {
      const body = (await request.json().catch(() => null)) as { eventId?: string } | null;
      const eventId = String(body?.eventId ?? "").trim();
      if (!eventId) return json({ error: "Plan id required" }, 400);
      const plan = await env.DB.prepare("SELECT id, title, host_name FROM events WHERE id = ?")
        .bind(eventId)
        .first<{ id: string; title: string; host_name: string }>();
      if (!plan) return json({ error: "Plan not found" }, 404);
      const rows = await env.DB.prepare(
        `SELECT j.user_sub AS sub, j.joined_at, u.name, u.email
         FROM joins j LEFT JOIN users u ON u.sub = j.user_sub
         WHERE j.event_id = ? ORDER BY j.joined_at ASC LIMIT 500`,
      )
        .bind(eventId)
        .all<{ sub: string; joined_at: string; name: string | null; email: string | null }>();
      /* moderators may need a contact in an emergency, so every look leaves a trace */
      await audit(env, user.sub, "admin.attendees", eventId, `${rows.results.length} rows`);
      return json({ event: plan, attendees: rows.results });
    }

    return json({ error: "Not found" }, 404);
  }

  /* ---- POST /api/me/email-pref: the attendee's own email switch ---- */
  if (path === "/api/me/email-pref" && request.method === "POST") {
    const updates = ((await request.json().catch(() => null)) as { updates?: unknown } | null)
      ?.updates;
    const on = updates !== false;
    await env.DB.prepare("UPDATE users SET email_off = ? WHERE sub = ?")
      .bind(on ? 0 : 1, user.sub)
      .run();
    await audit(env, user.sub, "me.email", user.sub, on ? "on" : "off");
    return json({ emailUpdates: on });
  }

  /* ---- GET /api/dashboard: my plans, who's coming, plans I joined ---- */
  if (path === "/api/dashboard" && request.method === "GET") {
    /* reaches per plan, read with the rest of the organiser's private page */
    const hosted = (
      await env.DB.prepare("SELECT * FROM events WHERE host_sub = ? ORDER BY starts_at ASC").bind(user.sub).all<EventRow>()
    ).results;
    const joinedRows = (
      await env.DB
        .prepare("SELECT event_id, joined_at FROM joins WHERE user_sub = ? ORDER BY joined_at DESC")
        .bind(user.sub)
        .all<{ event_id: string; joined_at: string }>()
    ).results;
    const joinedIds = joinedRows.map((r) => r.event_id);
    /* Privacy: an organiser sees the full list for the events they host.
       Attending someone else's event never grants the attendee list. */
    const hostedIds = hosted.map((e) => e.id);
    const participants: Record<string, { sub: string; name: string; joined_at: string }[]> = {};
    if (hostedIds.length) {
      const ph = hostedIds.map(() => "?").join(",");
      const jrows = (
        await env.DB
          .prepare(`SELECT event_id, user_sub, joined_at FROM joins WHERE event_id IN (${ph}) ORDER BY joined_at ASC`)
          .bind(...hostedIds)
          .all<{ event_id: string; user_sub: string; joined_at: string }>()
      ).results;
      const subs = [...new Set(jrows.map((r) => r.user_sub))];
      const names: Record<string, string> = {};
      if (subs.length) {
        const uph = subs.map(() => "?").join(",");
        const urows = (
          await env.DB
            .prepare(`SELECT sub, name FROM users WHERE sub IN (${uph})`)
            .bind(...subs)
            .all<{ sub: string; name: string }>()
        ).results;
        for (const u of urows) if (u.name) names[u.sub] = u.name;
      }
      for (const r of jrows) {
        (participants[r.event_id] ??= []).push({
          sub: r.user_sub,
          name: names[r.user_sub] || "Adda member",
          joined_at: r.joined_at,
        });
      }
    }

    const joined = joinedIds.length
      ? (
          await env.DB
            .prepare(`SELECT * FROM events WHERE id IN (${joinedIds.map(() => "?").join(",")})`)
            .bind(...joinedIds)
            .all<EventRow>()
        ).results
      : [];

    /* announcements for anything you host or attend */
    const notifyIds = [...new Set([...hostedIds, ...joinedIds])];
    const notifications = notifyIds.length
      ? (
          await env.DB.prepare(
            `SELECT n.id, n.event_id, n.kind, n.message, n.created_at, e.title AS event_title
             FROM event_notifications n LEFT JOIN events e ON e.id = n.event_id
             WHERE n.event_id IN (${notifyIds.map(() => "?").join(",")})
             ORDER BY n.created_at DESC LIMIT 20`,
          )
            .bind(...notifyIds)
            .all<Record<string, unknown>>()
        ).results
      : [];

    /* open reports are for the organiser's eyes (and admins) only */
    const incidents = hostedIds.length
      ? (
          await env.DB.prepare(
            `SELECT id, event_id, category, severity, message, status, created_at
             FROM incident_reports WHERE event_id IN (${hostedIds.map(() => "?").join(",")})
             ORDER BY (status = 'open') DESC, created_at DESC LIMIT 40`,
          )
            .bind(...hostedIds)
            .all<Record<string, unknown>>()
        ).results
      : [];

    const metrics: Record<
      string,
      { views: number; clicks: number; register_clicks: number; ig_reach: number | null }
    > = {};
    if (hostedIds.length) {
      const rows = await env.DB.prepare(
        `SELECT event_id, views, clicks, register_clicks, ig_reach
         FROM event_metrics WHERE event_id IN (${hostedIds.map(() => "?").join(",")})`,
      )
        .bind(...hostedIds)
        .all<{
          event_id: string;
          views: number;
          clicks: number;
          register_clicks: number;
          ig_reach: number | null;
        }>();
      for (const r of rows.results) {
        metrics[r.event_id] = {
          views: Number(r.views ?? 0),
          clicks: Number(r.clicks ?? 0),
          register_clicks: Number(r.register_clicks ?? 0),
          ig_reach: r.ig_reach === null ? null : Number(r.ig_reach),
        };
      }
    }

    const pref = await env.DB.prepare("SELECT email_off FROM users WHERE sub = ?")
      .bind(user.sub)
      .first<{ email_off: number }>();

    return json({
      emailUpdates: !Number(pref?.email_off ?? 0),
      hosted: hosted.map((r) => rowToEvent(r, audienceOf(r, user, true))),
      participants,
      joined: joined.map((r) => rowToEvent(r, audienceOf(r, user, true))),
      joinedAt: Object.fromEntries(joinedRows.map((r) => [r.event_id, r.joined_at])),
      metrics,
      verification: { status: user.verifiedStatus ?? "none", role: user.role ?? "user" },
      notifications,
      incidents,
    });
  }

  /* ---- POST /api/uploads: cover photo file -> R2, or D1 when R2 is off ---- */
  if (path === "/api/uploads" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as { data?: string } | null;
    const m = /^data:(image\/(jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(body?.data ?? "");
    if (!m) return json({ error: "Send an image as a base64 data URL" }, 400);
    const b64 = m[3]!;
    const cap = env.FILES ? 2_000_000 : D1_UPLOAD_B64_MAX;
    if (b64.length > cap)
      return json({ error: `That image is too large — keep it under ${env.FILES ? "1.5" : "0.8"} MB` }, 413);
    /* per-account quota: 20 covers a day, 120 in total */
    const daily = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM uploads WHERE user_sub = ? AND created_at >= datetime('now','-1 day')",
    )
      .bind(user.sub)
      .first<{ n: number }>();
    if (Number(daily?.n ?? 0) >= 20)
      return json({ error: "Upload limit reached for today — try again tomorrow" }, 429);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const mime = m[1]!;
    const ext = m[2] === "jpeg" ? "jpg" : m[2]!;
    const key = `covers/${crypto.randomUUID()}.${ext}`;
    if (env.FILES) {
      await env.FILES.put(key, bytes.buffer as ArrayBuffer, {
        httpMetadata: { contentType: mime, cacheControl: UPLOAD_CACHE },
      });
    } else {
      await env.DB.prepare("INSERT INTO files (key, mime, bytes, body) VALUES (?,?,?,?)")
        .bind(key, mime, bytes.byteLength, bytes)
        .run();
    }
    await env.DB.prepare("INSERT INTO uploads (key, user_sub, bytes) VALUES (?,?,?)")
      .bind(key, user.sub, bytes.byteLength)
      .run();
    return json({ url: `/uploads/${key}` }, 201);
  }

  /* ---- POST /api/realtime/ticket ---- */
  if (path === "/api/realtime/ticket" && request.method === "POST") {
    if (!env.REALTIME) return json({ error: "Realtime not available" }, 503);
    const body = (await request.json().catch(() => null)) as { room?: string } | null;
    const room = body?.room ?? "";
    const match = room.match(/^event:([A-Za-z0-9_-]{1,40})$/);
    if (!match) return json({ error: "Invalid room" }, 400);
    const member = await isMember(env, match[1]!, user.sub);
    if (!member) return json({ error: "Join this plan to enter its room" }, 403);
    try {
      const ticket = await createRealtimeTicket(env, {
        room,
        userId: user.sub,
        origin: new URL(request.url).origin,
        publish: false,
        presence: true,
      });
      return json(ticket);
    } catch (err) {
      console.error("realtime ticket failed", err);
      return json({ error: "Realtime unavailable" }, 503);
    }
  }

  return json({ error: "Not found" }, 404);
}

function appFor(env: Env, origin: string) {
  const cached = apps.get(origin);
  if (cached) return cached;
  const auth = createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: origin,
    allowInsecureLocalhost: origin.startsWith("http://127.0.0.1") || origin.startsWith("http://localhost"),
  });
  const app = auth.wrap(async (request: Request, env: Env) => {
    try {
      return await handle(request, env);
    } catch (err) {
      console.error("unhandled api error", err);
      return json({ error: "Something went wrong on the server — try again" }, 500);
    }
  });
  apps.set(origin, app);
  auths.set(origin, auth);
  return app;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return appFor(env, new URL(request.url).origin)(request, env);
  },
};
