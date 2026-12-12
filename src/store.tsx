import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { api, endCookieSession, type Bootstrap, type SessionUser } from "./api";
import { describeError } from "./feedback";
import { bearerToken, signOutAll, subscribeAuth } from "./firebase";
import { EVENTS, NAME_POOL, PACKAGES, VIBE_POOL, type AppEvent } from "./data";

export interface Toast {
  id: number;
  emoji: string;
  title: string;
  sub?: string;
  color?: string;
}

export interface FeedItem {
  id: number;
  emoji: string;
  text: string;
  city: string;
  at: number;
}

export type Mode = "loading" | "server" | "local";

export interface BoardStats {
  events: number;
  joins: number;
  joinsThisWeek: number;
  featured: number;
}

interface StoreShape {
  mode: Mode;
  /** why the first /api/bootstrap call failed, shown on the private pages */
  bootError: string;
  user: SessionUser | null;
  events: AppEvent[];
  joined: string[];
  saved: string[];
  toggleSave: (id: string) => void;
  stats: BoardStats;
  toasts: Toast[];
  feed: FeedItem[];
  burst: { id: number; x: number; y: number } | null;
  join: (id: string, x?: number, y?: number) => void;
  leave: (id: string) => void;
  publish: (draft: PublishDraft) => Promise<string>;
  pushToast: (t: Omit<Toast, "id">) => void;
  triggerBurst: (x: number, y: number) => void;
  replaceEvent: (event: AppEvent) => void;
  signIn: (returnTo?: string) => void;
  signOut: () => void;
}

export interface PublishDraft {
  title: string;
  category: AppEvent["category"];
  city: AppEvent["city"];
  area: string;
  lat: number;
  lng: number;
  startsAt: string;
  price: number;
  capacity: number;
  blurb: string;
  vibes: string[];
  emoji: string;
  gradient: [string, string];
  cover?: string;
  photos?: string[];
  venueNote?: string;
  venueExact?: boolean;
  safety?: Record<string, boolean>;
  terms?: string;
}

const Ctx = createContext<StoreShape | null>(null);

export function useApp(): StoreShape {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppProvider");
  return v;
}

const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(arr: T[]): T => arr[rnd(arr.length)];

export function AppProvider({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("loading");
  const [bootError, setBootError] = useState("");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [events, setEvents] = useState<AppEvent[]>(EVENTS);
  const [joined, setJoined] = useState<string[]>([]);
  /* bookmarks are a personal shortlist, so they live in the browser like the
     theme choice — no account needed and nothing is sent anywhere */
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("adda-saved");
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  });
  const [stats, setStats] = useState<BoardStats>({ events: EVENTS.length, joins: 0, joinsThisWeek: 0, featured: 0 });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [burst, setBurst] = useState<{ id: number; x: number; y: number } | null>(null);

  const seq = useRef(1);
  const idRef = useRef(1);
  const eventsRef = useRef<AppEvent[]>(events);
  const modeRef = useRef<Mode>("loading");

  useEffect(() => {
    eventsRef.current = events;
  }, [events]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = seq.current++;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4600);
  }, []);

  const triggerBurst = useCallback((x: number, y: number) => {
    setBurst({ id: seq.current++, x, y });
    window.setTimeout(() => setBurst(null), 1400);
  }, []);

  const pushFeed = useCallback((item: Omit<FeedItem, "id" | "at">) => {
    setFeed((prev) => [{ ...item, id: seq.current++, at: Date.now() }, ...prev].slice(0, 8));
  }, []);

  const replaceEvent = useCallback((ev: AppEvent) => {
    setEvents((prev) => prev.map((e) => (e.id === ev.id ? ev : e)));
  }, []);

  const toggleSave = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem("adda-saved", JSON.stringify(next));
      } catch {
        /* storage blocked — the shortlist still works for this session */
      }
      return next;
    });
  }, []);

  /* ---------------- bootstrap + live sync ---------------- */
  useEffect(() => {
    let cancelled = false;

    const load = async (initial: boolean, attempt = 0) => {
      let res = await api<Bootstrap>("/api/bootstrap");
      /* A session the server no longer accepts (a stale token) is not an
         offline app: mint a fresh token once and try again. */
      if (res.status === 401 && attempt === 0) {
        const fresh = await bearerToken(true).catch(() => null);
        if (fresh) res = await api<Bootstrap>("/api/bootstrap", { token: fresh });
      }
      if (cancelled) return;
      const hasBackend = res.status === 200 && Array.isArray(res.data?.events);

      if (!hasBackend) {
        /* One slow or failed first call must not lock the app into demo mode.
           Retry twice before saying the backend is not there. */
        if (initial && attempt < 2) {
          window.setTimeout(() => void load(true, attempt + 1), 1200 * (attempt + 1));
          return;
        }
        if (initial) {
          setBootError(res.status === 0 ? "network unreachable" : `${res.status}: ${res.error || "no answer"}`);
          setMode("local");
        }
        return;
      }
      setBootError("");

      const data = res.data!;
      if (data.stats) setStats(data.stats);
      if (initial) {
        setEvents(data.events);
        setUser(data.user);
        setJoined(data.joined ?? []);
        setMode("server");
        return;
      }

      // sync + surface real changes as toasts/feed
      const before = eventsRef.current;
      for (const next of data.events) {
        const prev = before.find((e) => e.id === next.id);
        if (prev && next.attendees > prev.attendees) {
          const delta = next.attendees - prev.attendees;
          pushToast({
            emoji: next.emoji,
            title: `${delta} more pulled up to ${next.title}`,
            sub: `${next.area}, ${next.city}`,
            color: next.gradient[1],
          });
          pushFeed({ emoji: next.emoji, text: `${delta} joined ${next.title}`, city: next.city });
        }
      }
      setEvents(data.events);
      if (data.user) setUser(data.user);
      setJoined((prevJ) => {
        const set = new Set(data.joined ?? []);
        prevJ.forEach((id) => set.add(id));
        return [...set];
      });
    };

    void load(true);
    const poll = window.setInterval(() => void load(false), 20000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [pushToast, pushFeed]);

  /* ---------------- local-only crowd simulation ---------------- */
  useEffect(() => {
    if (mode === "server") return;
    const crowd = window.setInterval(() => {
      const current = eventsRef.current;
      const idx = rnd(current.length);
      const ev = current[idx];
      if (ev.attendees >= ev.capacity) return;
      const inc = 1 + rnd(3);
      const who = pick(NAME_POOL);
      const next = current.slice();
      next[idx] = {
        ...ev,
        attendees: Math.min(ev.capacity, ev.attendees + inc),
        going: [who, ...ev.going].slice(0, 6),
      };
      eventsRef.current = next;
      setEvents(next);
      if (Math.random() > 0.45) {
        pushToast({
          emoji: ev.emoji,
          title: `${who} +${inc} joined ${ev.title}`,
          sub: `${ev.area}, ${ev.city}`,
          color: ev.gradient[1],
        });
      }
      pushFeed({ emoji: ev.emoji, text: `${who} pulled up to ${ev.title}`, city: ev.city });
    }, 5200);
    return () => window.clearInterval(crowd);
  }, [mode, pushToast, pushFeed]);

  /* ---------------- promo analytics (local mode only) ---------------- */
  useEffect(() => {
    if (mode === "server") return;
    const analytics = window.setInterval(() => {
      setEvents((prev) =>
        prev.map((e) => {
          if (!e.promotion) return e;
          const w = PACKAGES.find((p) => p.tier === e.promotion!.tier)?.weight ?? 1;
          return {
            ...e,
            promotion: {
              ...e.promotion,
              impressions: (e.promotion.impressions ?? 0) + Math.round((6 + rnd(40)) * w),
              clicks: (e.promotion.clicks ?? 0) + Math.round((1 + rnd(7)) * w),
            },
          };
        }),
      );
    }, 2800);
    return () => window.clearInterval(analytics);
  }, [mode]);

  /* ---------------- auth ---------------- */
  /* Firebase owns the client session; mirror it into the store so the UI
     (and every API call, via the bearer token) knows who is signed in. */
  useEffect(
    () =>
      subscribeAuth((fb) => {
        if (fb) {
          setUser({
            sub: `fb_${fb.uid}`,
            name: fb.displayName ?? undefined,
            email: fb.email ?? undefined,
            picture: fb.photoURL ?? undefined,
          });
          return;
        }
        setUser((prev) => (prev?.sub.startsWith("fb_") ? null : prev));
      }),
    [],
  );

  const signIn = useCallback(
    (returnTo?: string) => {
      nav(`/login?next=${encodeURIComponent(returnTo ?? window.location.pathname)}`);
    },
    [nav],
  );

  const signOut = useCallback(() => {
    /* Both sessions must end: the Firebase one in this browser, and the
       one-tap cookie session on the worker. A reload alone would keep the
       cookie user signed in. */
    try {
      sessionStorage.setItem("adda-auth-flash", "out");
    } catch {
      /* storage blocked — only the toast is lost */
    }
    void Promise.allSettled([signOutAll(), endCookieSession()]).finally(() => {
      window.location.assign("/");
    });
  }, []);

  /* A sign-in on /login sets a one-shot flag, because that page reloads.
     Read it once and greet the person here. */
  useEffect(() => {
    let kind: string | null = null;
    try {
      kind = sessionStorage.getItem("adda-auth-flash");
      sessionStorage.removeItem("adda-auth-flash");
    } catch {
      /* storage blocked — no greeting, nothing breaks */
    }
    if (kind === "new") {
      pushToast({
        emoji: "🎉",
        title: "Account created",
        sub: "Welcome to adda — host a plan or join one",
        color: "#CBFF3D",
      });
    } else if (kind === "back") {
      pushToast({ emoji: "👋", title: "Signed in", sub: "You can now register, chat and host", color: "#2FE6E6" });
    } else if (kind === "out") {
      pushToast({ emoji: "👋", title: "Logged out", sub: "Your bookings stay on your account", color: "#2FE6E6" });
    }
  }, [pushToast]);

  /* ---------------- actions ---------------- */
  const join = useCallback(
    (id: string, x?: number, y?: number) => {
      const ev = eventsRef.current.find((e) => e.id === id);
      if (!ev) return;

      /* joining needs a real account in every mode — no anonymous registrations */
      if (!user) {
        pushToast({ emoji: "🔐", title: "Sign in to join this plan", sub: "Taking you to the sign-in page…", color: "#2FE6E6" });
        window.setTimeout(() => signIn(window.location.pathname), 800);
        return;
      }

      if (modeRef.current === "server") {
        if (ev.attendees >= ev.capacity) {
          pushToast({ emoji: "😅", title: "It's full", sub: `${ev.title} hit capacity`, color: "#FF2E86" });
          return;
        }
        // optimistic
        setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, attendees: e.attendees + 1 } : e)));
        setJoined((prev) => (prev.includes(id) ? prev : [...prev, id]));
        if (x !== undefined && y !== undefined) triggerBurst(x, y);
        void api<{ event: AppEvent }>(`/api/events/${id}/join`, { method: "POST" }).then((res) => {
          if (res.status === 200 && res.data?.event) {
            replaceEvent(res.data.event);
            pushToast({ emoji: "🎉", title: `You're in: ${res.data.event.title}`, sub: "Chat unlocked below", color: "#CBFF3D" });
            pushFeed({ emoji: res.data.event.emoji, text: `You joined ${res.data.event.title}`, city: res.data.event.city });
          } else {
            setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, attendees: Math.max(0, e.attendees - 1) } : e)));
            setJoined((prev) => prev.filter((j) => j !== id));
            pushToast({ emoji: "😵", title: "Couldn't join", sub: describeError(res.status, res.error), color: "#FF2E86" });
          }
        });
        return;
      }

      // local demo mode
      setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, attendees: Math.min(e.capacity, e.attendees + 1) } : e)));
      setJoined((prev) => (prev.includes(id) ? prev : [...prev, id]));
      if (x !== undefined && y !== undefined) triggerBurst(x, y);
      pushToast({ emoji: "🎉", title: `You're in: ${ev.title}`, sub: "Ticket saved to your weekend", color: "#CBFF3D" });
      pushFeed({ emoji: "🎟️", text: `You joined ${ev.title}`, city: ev.city });
    },
    [user, pushToast, pushFeed, triggerBurst, replaceEvent, signIn],
  );

  const leave = useCallback(
    (id: string) => {
      const ev = eventsRef.current.find((e) => e.id === id);
      if (modeRef.current === "server") {
        setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, attendees: Math.max(0, e.attendees - 1) } : e)));
        setJoined((prev) => prev.filter((j) => j !== id));
        void api<{ event: AppEvent }>(`/api/events/${id}/leave`, { method: "POST" }).then((res) => {
          if (res.status === 200 && res.data?.event) replaceEvent(res.data.event);
        });
      } else {
        setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, attendees: Math.max(0, e.attendees - 1) } : e)));
        setJoined((prev) => prev.filter((j) => j !== id));
      }
      if (ev) pushToast({ emoji: "👋", title: `Left ${ev.title}`, sub: "Your spot is open again", color: "#FF4FD8" });
    },
    [pushToast, replaceEvent],
  );

  const publish = useCallback(
    async (draft: PublishDraft): Promise<string> => {
      /* publishing needs a real account in every mode */
      if (!user) {
        pushToast({ emoji: "🔐", title: "Sign in to publish", sub: "Taking you to the sign-in page…", color: "#2FE6E6" });
        window.setTimeout(() => signIn(window.location.pathname), 800);
        return "";
      }

      if (modeRef.current === "server") {
        const res = await api<{ event: AppEvent }>("/api/events", { method: "POST", body: draft });
        if (res.status === 201 && res.data?.event) {
          const ev = res.data.event;
          setEvents((prev) => [ev, ...prev]);
          pushToast({ emoji: "🎉", title: "Event created", sub: `“${ev.title}” is live`, color: "#6C2BFF" });
          pushFeed({ emoji: ev.emoji, text: `${ev.title} just dropped`, city: ev.city });
          return ev.id;
        }
        pushToast({ emoji: "😵", title: "Couldn't publish", sub: describeError(res.status, res.error), color: "#FF2E86" });
        return "";
      }

      const id = `u${idRef.current++}`;
      const ev: AppEvent = {
        id,
        title: draft.title,
        category: draft.category,
        city: draft.city,
        area: draft.area,
        lat: draft.lat,
        lng: draft.lng,
        startsAt: draft.startsAt,
        host: { name: "You", initials: "YOU", color: "#6C2BFF", verified: true },
        owned: true,
        price: draft.price,
        capacity: draft.capacity,
        attendees: 1,
        reactions: 0,
        vibes: draft.vibes.length ? draft.vibes : [pick(VIBE_POOL)],
        blurb: draft.blurb,
        about: [draft.blurb, "This plan is brand new — be the first to drag your friends in."],
        emoji: draft.emoji,
        gradient: draft.gradient,
        cover: draft.cover,
        photos: draft.photos ?? [],
        venueNote: draft.venueNote,
        venueExact: draft.venueExact,
        safety: draft.safety,
        terms: draft.terms,
        status: "active",
        going: ["You"],
        promotion: null,
      };
      setEvents((prev) => [ev, ...prev]);
      pushToast({ emoji: "🎉", title: "Event created", sub: `“${ev.title}” is live`, color: "#6C2BFF" });
      pushFeed({ emoji: ev.emoji, text: `${ev.title} just dropped`, city: ev.city });
      return id;
    },
    [user, pushFeed, pushToast, signIn],
  );

  const value = useMemo<StoreShape>(
    () => ({
      mode,
      bootError,
      user,
      events,
      joined,
      saved,
      toggleSave,
      stats,
      toasts,
      feed,
      burst,
      join,
      leave,
      publish,
      pushToast,
      triggerBurst,
      replaceEvent,
      signIn,
      signOut,
    }),
    [mode, bootError, user, events, joined, saved, toggleSave, stats, toasts, feed, burst, join, leave, publish, pushToast, triggerBurst, replaceEvent, signIn, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}