/* Shared, DOM-free SEO metadata: used by the Worker (server-rendered head)
   and by the SPA (route changes). Keep it free of imports so both bundles
   stay small. */

export const SITE_NAME = "adda.";
export const SITE_TAGLINE = "the Tricity's event board";
export const DEFAULT_DESCRIPTION =
  "Discover and create house parties, long drives, meetups and weekend plans across Chandigarh, Mohali and Panchkula. Verified organisers, event group chats and safety reporting.";
export const DEFAULT_IMAGE = "/og-default.jpg";

export const SEO_CITIES = ["Chandigarh", "Mohali", "Panchkula"] as const;
export type SeoCity = (typeof SEO_CITIES)[number];

export const SEO_CATEGORIES = [
  "House Party",
  "Long Drive",
  "Weekend Plan",
  "Event",
  "Chill Session",
  "Gig",
] as const;
export type SeoCategory = (typeof SEO_CATEGORIES)[number];

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const citySlug = (city: string) => slugify(city);
export const categorySlug = (category: string) => slugify(category);
export const cityFromSlug = (value?: string | null): SeoCity | null =>
  SEO_CITIES.find((c) => slugify(c) === value) ?? null;
export const categoryFromSlug = (value?: string | null): SeoCategory | null =>
  SEO_CATEGORIES.find((c) => slugify(c) === value) ?? null;

export interface SeoMeta {
  title: string;
  description: string;
  /** site-relative path used for the canonical URL */
  path: string;
  image?: string | null;
  type?: "website" | "article";
  noindex?: boolean;
  /** schema.org nodes, wrapped in an @graph by the consumer */
  jsonLd?: unknown[];
}

export interface SeoEvent {
  id: string;
  title: string;
  blurb: string;
  category: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
  startsAt: string;
  price: number;
  capacity: number;
  attendees: number;
  cover?: string | null;
  emoji?: string;
  status?: string;
  host?: { name: string; verified?: boolean };
}

const REGION: Record<string, string> = {
  Chandigarh: "Chandigarh",
  Mohali: "Punjab",
  Panchkula: "Haryana",
};

export const truncate = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
};

export const eventWhen = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    });
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
};

const absolute = (origin: string, pathOrUrl: string) =>
  /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${origin}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;

const priceText = (price: number) => (price > 0 ? `₹${price} entry` : "free entry");

/* ---------------- structured data ---------------- */

/* Stable @id values so Event and WebPage nodes can point at one site and
   one organisation instead of repeating them on every page. */
const websiteId = (origin: string) => `${origin}/#website`;
const organizationId = (origin: string) => `${origin}/#organization`;
const pageId = (url: string) => `${url}#webpage`;

export function webPageJsonLd(input: {
  name: string;
  description: string;
  path: string;
  origin: string;
}): Record<string, unknown> {
  const url = absolute(input.origin, input.path);
  return {
    "@type": "WebPage",
    "@id": pageId(url),
    url,
    name: input.name,
    description: truncate(input.description, 300),
    inLanguage: "en-IN",
    isPartOf: { "@id": websiteId(input.origin) },
    publisher: { "@id": organizationId(input.origin) },
  };
}

export function eventJsonLd(e: SeoEvent, origin: string): Record<string, unknown> {
  const url = `${origin}/events/${e.id}`;
  const image = absolute(origin, e.cover || DEFAULT_IMAGE);
  const soldOut = e.attendees >= e.capacity;
  return {
    "@type": "Event",
    "@id": url,
    mainEntityOfPage: pageId(url),
    name: e.title,
    description: truncate(e.blurb || `${e.category} in ${e.area}, ${e.city}`, 300),
    startDate: e.startsAt,
    eventStatus:
      e.status === "cancelled"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    url,
    image: [image],
    isAccessibleForFree: e.price === 0,
    maximumAttendeeCapacity: e.capacity,
    remainingAttendeeCapacity: Math.max(0, e.capacity - e.attendees),
    location: {
      "@type": "Place",
      name: `${e.area}, ${e.city}`,
      address: {
        "@type": "PostalAddress",
        addressLocality: e.city,
        addressRegion: REGION[e.city] ?? "",
        addressCountry: "IN",
      },
      /* area-level coordinates only — the exact venue stays private */
      geo: { "@type": "GeoCoordinates", latitude: e.lat, longitude: e.lng },
    },
    organizer: {
      "@type": "Organization",
      name: e.host?.name || SITE_NAME,
      url: `${origin}/`,
    },
    inLanguage: "en-IN",
    offers: {
      "@type": "Offer",
      url,
      price: e.price,
      priceCurrency: "INR",
      availability: soldOut
        ? "https://schema.org/SoldOut"
        : "https://schema.org/InStock",
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[], origin: string) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absolute(origin, item.path),
    })),
  };
}

export function websiteJsonLd(origin: string) {
  return {
    "@type": "WebSite",
    "@id": websiteId(origin),
    name: SITE_NAME,
    alternateName: "adda Tricity",
    url: `${origin}/`,
    description: DEFAULT_DESCRIPTION,
    inLanguage: "en-IN",
    potentialAction: {
      "@type": "SearchAction",
      target: `${origin}/explore?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function organizationJsonLd(origin: string) {
  return {
    "@type": "Organization",
    "@id": organizationId(origin),
    name: SITE_NAME,
    url: `${origin}/`,
    logo: absolute(origin, DEFAULT_IMAGE),
    email: "support@adda.in",
    areaServed: SEO_CITIES.map((c) => ({ "@type": "City", name: c })),
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "support@adda.in",
      areaServed: "IN",
    },
  };
}

/* Plain-text answers that match the visible FAQ on /help. */
const FAQ: { q: string; a: string }[] = [
  {
    q: "How do I create an event?",
    a: "Sign in, tap Create event, and fill in the title, date, venue and a one-line description. Drop the pin on the map where the venue actually is, then publish. You can edit or cancel it later from the event page.",
  },
  {
    q: "How do I register for an event?",
    a: "Open any event and press Register. You need an account so the organiser knows who is coming and the group chat stays limited to registered people. Free events cost nothing to join.",
  },
  {
    q: "What does the checkmark next to an organiser's name mean?",
    a: "An adda moderator reviewed that person's ID and contact details. Nobody is verified automatically, and the badge cannot be bought: boosting an event buys placement, never trust.",
  },
  {
    q: "Can I edit or cancel my event?",
    a: "Yes. If you are the organiser, the event page shows Manage event: change the details or the capacity, cancel with a reason, or mark it completed. Cancelling notifies everyone registered.",
  },
  {
    q: "How accurate is the map pin?",
    a: "The pin is exactly where the organiser placed it. If they marked the location as approximate, the event page says so; confirm the exact address with them in the group chat before travelling.",
  },
  {
    q: "Someone made me uncomfortable at an event. What do I do?",
    a: "If you are in immediate danger, call 112 first. Then file a confidential report from the Safety & trust page; you can hide your name from the organiser and still give moderators a way to follow up. You can also report a message from inside the event chat.",
  },
  {
    q: "What does a boost cost, and what does it buy?",
    a: "₹49 for 24 hours or ₹149 for 7 days. A boosted plan appears in the Featured row and is labelled as featured.",
  },
  {
    q: "Can I pay for a boost right now?",
    a: "Not yet. No payment gateway is connected, so nothing can be bought and nothing is charged.",
  },
  {
    q: "Are the online now counts real?",
    a: "The homepage stats come from the database: real events, real registrations and real featured plans. Route previews on the map are illustrative suggested routes, not live GPS tracking of anyone.",
  },
  {
    q: "How do I delete my data?",
    a: "Write to support@adda.in from the email on your account and we delete your profile, registrations and chat messages. Reports you filed are kept only as long as a safety case needs them.",
  },
  {
    q: "Who runs adda?",
    a: "A small team in the Tricity. We are in an early pilot: some things are still manual, and we read every piece of feedback.",
  },
];

export function faqJsonLd(origin: string) {
  return {
    "@type": "FAQPage",
    "@id": `${origin}/help#faq`,
    url: `${origin}/help`,
    inLanguage: "en-IN",
    isPartOf: { "@id": websiteId(origin) },
    mainEntity: FAQ.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/* ---------------- page metadata ---------------- */

export function eventSeo(e: SeoEvent, origin: string): SeoMeta {
  const cancelled = e.status === "cancelled";
  const where = `${e.area ? `${e.area}, ` : ""}${e.city}`;
  const title = truncate(`${e.title} — ${e.category} in ${where}`, 70);
  const description = truncate(
    `${cancelled ? "Cancelled: " : ""}${e.blurb || `${e.category} in ${where}.`} ${where} · ${priceText(e.price)} · ${e.attendees}/${e.capacity} registered.`,
    160,
  );
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    path: `/events/${e.id}`,
    image: e.cover || DEFAULT_IMAGE,
    type: "article",
    noindex: cancelled,
    jsonLd: [
      eventJsonLd(e, origin),
      breadcrumbJsonLd(
        [
          { name: "adda.", path: "/" },
          { name: `Events in ${e.city}`, path: `/events-in/${citySlug(e.city)}` },
          { name: e.category, path: `/events-in/${citySlug(e.city)}/${categorySlug(e.category)}` },
          { name: e.title, path: `/events/${e.id}` },
        ],
        origin,
      ),
    ],
  };
}

export function homeSeo(origin: string): SeoMeta {
  return {
    title: `${SITE_NAME} — events in Chandigarh, Mohali & Panchkula`,
    description: DEFAULT_DESCRIPTION,
    path: "/",
    image: DEFAULT_IMAGE,
    jsonLd: [
      websiteJsonLd(origin),
      organizationJsonLd(origin),
      webPageJsonLd({
        name: `${SITE_NAME} — ${SITE_TAGLINE}`,
        description: DEFAULT_DESCRIPTION,
        path: "/",
        origin,
      }),
      breadcrumbJsonLd([{ name: "adda.", path: "/" }], origin),
    ],
  };
}

export function exploreSeo(origin: string): SeoMeta {
  return {
    title: `Explore events in the Tricity — house parties, drives & gigs | ${SITE_NAME}`,
    description:
      "Browse every Chandigarh, Mohali and Panchkula plan as a card grid: house parties, long drives, gigs, open mics and weekend plans, filterable by city and category.",
    path: "/explore",
    image: DEFAULT_IMAGE,
    jsonLd: [
      {
        "@type": "CollectionPage",
        "@id": pageId(`${origin}/explore`),
        url: `${origin}/explore`,
        name: "Explore events in the Tricity",
        inLanguage: "en-IN",
        isPartOf: { "@id": websiteId(origin) },
        publisher: { "@id": organizationId(origin) },
      },
      breadcrumbJsonLd(
        [
          { name: "adda.", path: "/" },
          { name: "Explore events", path: "/explore" },
        ],
        origin,
      ),
    ],
  };
}

export function mapSeo(origin: string): SeoMeta {
  return {
    title: `Event map — every plan in the Tricity | ${SITE_NAME}`,
    description:
      "Every Chandigarh, Mohali and Panchkula event on one map: house parties, long drives, gigs and weekend plans, with venue pins placed by organisers.",
    path: "/map",
    image: DEFAULT_IMAGE,
    jsonLd: [
      {
        "@type": "WebPage",
        "@id": pageId(`${origin}/map`),
        url: `${origin}/map`,
        name: "Event map",
        inLanguage: "en-IN",
        isPartOf: { "@id": websiteId(origin) },
        publisher: { "@id": organizationId(origin) },
      },
      breadcrumbJsonLd(
        [
          { name: "adda.", path: "/" },
          { name: "Event map", path: "/map" },
        ],
        origin,
      ),
    ],
  };
}

export function landingSeo(
  city: SeoCity,
  category: SeoCategory | null,
  origin: string,
  count = 0,
): SeoMeta {
  const path = category
    ? `/events-in/${citySlug(city)}/${categorySlug(category)}`
    : `/events-in/${citySlug(city)}`;
  const label = category ? `${category} in ${city}` : `Events in ${city}`;
  const description = category
    ? `Browse ${category.toLowerCase()} plans in ${city} — dates, areas, entry prices and capacity, posted by verified and unverified organisers. ${count ? `${count} live right now.` : ""}`.trim()
    : `Every plan happening in ${city}: house parties, long drives, gigs, open mics and weekend plans. See dates, areas, entry prices and who's registered. ${count ? `${count} live right now.` : ""}`.trim();
  return {
    title: `${label} | ${SITE_NAME}`,
    description: truncate(description, 160),
    path,
    image: DEFAULT_IMAGE,
    jsonLd: [
      {
        "@type": "CollectionPage",
        "@id": pageId(absolute(origin, path)),
        name: label,
        description: truncate(description, 200),
        url: absolute(origin, path),
        inLanguage: "en-IN",
        isPartOf: { "@id": websiteId(origin) },
        publisher: { "@id": organizationId(origin) },
      },
      breadcrumbJsonLd(
        category
          ? [
              { name: "adda.", path: "/" },
              { name: `Events in ${city}`, path: `/events-in/${citySlug(city)}` },
              { name: category, path },
            ]
          : [
              { name: "adda.", path: "/" },
              { name: `Events in ${city}`, path },
            ],
        origin,
      ),
    ],
  };
}

const STATIC_PAGES: Record<string, Omit<SeoMeta, "path">> = {
  "/eat-out": {
    title: `Eat out in the Tricity — cafés, dhabas & late-night | ${SITE_NAME}`,
    description:
      "Community picks for food around Chandigarh, Mohali and Panchkula: brunch spots, late-night thalis, chai corners and dessert runs before or after a plan.",
    image: DEFAULT_IMAGE,
  },
  "/safety": {
    title: `Safety & trust — how adda keeps plans accountable | ${SITE_NAME}`,
    description:
      "How event safety works on adda: organiser checklists, verified accounts, private attendee lists, reporting and emergency contacts for Tricity events.",
    image: DEFAULT_IMAGE,
  },
  "/help": {
    title: `Help & FAQs — creating, joining and hosting events | ${SITE_NAME}`,
    description:
      "Answers about joining a plan, privacy of venue addresses, attendee lists, cancellations and promoting an event across Chandigarh, Mohali and Panchkula.",
    image: DEFAULT_IMAGE,
  },
  "/feedback": {
    title: `Feedback — tell us what to fix | ${SITE_NAME}`,
    description:
      "Send adda feedback about an event, an organiser or the app itself. Every note is read by the team that runs the Tricity board.",
    image: DEFAULT_IMAGE,
  },
  "/create": {
    title: `Create an event in the Tricity — free in four steps | ${SITE_NAME}`,
    description:
      "Post a house party, long drive, gig or meetup in Chandigarh, Mohali or Panchkula: name it, pin the venue, set capacity and safety, publish in about a minute.",
    image: DEFAULT_IMAGE,
  },
  "/promote": {
    title: `Promote your event across the Tricity | ${SITE_NAME}`,
    description:
      "Boost a plan to the top of the city feed and the event map with a 24-hour or 7-day placement. Clear pricing, real stats, no auto-renewals.",
    image: DEFAULT_IMAGE,
  },
  "/login": {
    title: `Sign in | ${SITE_NAME}`,
    description: "Sign in to adda to create events, join plans and manage your organiser dashboard.",
    noindex: true,
  },
  "/dashboard": {
    title: `Organiser dashboard | ${SITE_NAME}`,
    description: "Your events, attendees and boosts in one place.",
    noindex: true,
  },
  "/admin": {
    title: `Moderator console | ${SITE_NAME}`,
    description: "Private moderation tools.",
    noindex: true,
  },
  "/admin/login": {
    title: `Moderator sign-in | ${SITE_NAME}`,
    description: "Private moderation sign-in.",
    noindex: true,
  },
  "/duck": {
    title: `Admin dashboard | ${SITE_NAME}`,
    description: "Private admin dashboard.",
    noindex: true,
  },
};

export function staticSeo(pathname: string, origin: string): SeoMeta | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return homeSeo(origin);
  if (clean === "/explore") return exploreSeo(origin);
  if (clean === "/map") return mapSeo(origin);
  const page = STATIC_PAGES[clean];
  if (!page) return null;
  /* private pages stay out of structured data; public ones get a WebPage
     node so the graph always names the page that was crawled */
  const jsonLd = page.noindex
    ? []
    : [
        webPageJsonLd({
          name: page.title.split(" | ")[0] ?? page.title,
          description: page.description,
          path: clean,
          origin,
        }),
        ...(clean === "/help" ? [faqJsonLd(origin)] : []),
      ];
  return { ...page, path: clean, jsonLd };
}

export function notFoundSeo(_origin: string): SeoMeta {
  return {
    title: `Page not found | ${SITE_NAME}`,
    description: "That page isn't on the Tricity board. Browse live events instead.",
    path: "/404",
    noindex: true,
    jsonLd: [],
  };
}

/* ---------------- paths ---------------- */

export const STATIC_SITEMAP_PATHS = [
  "/",
  "/explore",
  "/map",
  "/eat-out",
  "/safety",
  "/help",
  "/create",
  "/promote",
  "/feedback",
];

export function landingPaths(): string[] {
  const out: string[] = [];
  for (const city of SEO_CITIES) {
    out.push(`/events-in/${citySlug(city)}`);
    for (const category of SEO_CATEGORIES) {
      out.push(`/events-in/${citySlug(city)}/${categorySlug(category)}`);
    }
  }
  return out;
}

export const landingPath = (city: SeoCity, category?: SeoCategory | null) =>
  category
    ? `/events-in/${citySlug(city)}/${categorySlug(category)}`
    : `/events-in/${citySlug(city)}`;
