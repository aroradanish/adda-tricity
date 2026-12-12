export type City = "Chandigarh" | "Mohali" | "Panchkula";

export type Category =
  | "House Party"
  | "Long Drive"
  | "Weekend Plan"
  | "Event"
  | "Chill Session"
  | "Gig";

export type PromoTier = "spotlight" | "trending" | "hero";

export interface Promotion {
  tier: PromoTier;
  startedAt: number;
  daysLeft: number;
  /* Private organiser analytics — the server sends these only to the host
     (and admins), so public responses have them undefined. */
  impressions?: number;
  clicks?: number;
  spent?: number;
}

export interface Host {
  name: string;
  initials: string;
  color: string;
  verified?: boolean;
}

export interface AppEvent {
  id: string;
  title: string;
  category: Category;
  city: City;
  area: string;
  lat: number;
  lng: number;
  startsAt: string; // ISO date
  host: Host;
  owned?: boolean;
  price: number; // 0 = free
  capacity: number;
  attendees: number;
  reactions: number;
  vibes: string[];
  blurb: string;
  about: string[];
  emoji: string;
  gradient: [string, string];
  cover?: string; // optional photo cover (URL) — falls back to the gradient poster
  photos?: string[]; // extra photos in the organiser's gallery (up to 6)
  route?: [number, number][];
  live?: boolean;
  going: string[]; // recent joiners
  promotion?: Promotion | null;
  /* ---- trust + lifecycle (server-controlled) ---- */
  status?: "active" | "cancelled" | "completed";
  venueNote?: string; // street address the organiser typed
  venueExact?: boolean; // is the pin the actual venue, or just the neighbourhood?
  safety?: Partial<Record<SafetyKey, boolean>>;
  terms?: string; // organiser-written terms & conditions (optional)
  cancelledAt?: string;
  cancelledReason?: string;
}

export type SafetyKey =
  | "capacity"
  | "exits"
  | "firstAid"
  | "security"
  | "fire"
  | "contact"
  | "permission";

export const SAFETY_ITEMS: { key: SafetyKey; label: string; hint: string }[] = [
  { key: "capacity", label: "Venue capacity checked", hint: "The venue can legally hold the number of people you're inviting" },
  { key: "exits", label: "Emergency exits known", hint: "You know where they are and they're unobstructed" },
  { key: "firstAid", label: "First aid on hand", hint: "A stocked kit, and someone who knows how to use it" },
  { key: "security", label: "Crowd + security sorted", hint: "Someone is on the door and knows the guest list" },
  { key: "fire", label: "Fire safety checked", hint: "Extinguishers / no open flame near anything flammable" },
  { key: "contact", label: "Emergency contact shared", hint: "A named person and number attendees can reach during the plan" },
  { key: "permission", label: "Venue permission recorded", hint: "Owner / society / venue has approved the gathering" },
];

export interface PromoPackage {
  tier: PromoTier;
  name: string;
  price: number;
  days: number; // how long the boost runs
  emoji: string;
  color: string;
  perks: string[];
  weight: number; // analytics tick weight
}

export const CITIES: City[] = ["Chandigarh", "Mohali", "Panchkula"];

export const CATEGORIES: { name: Category; emoji: string; color: string }[] = [
  { name: "House Party", emoji: "🏠", color: "#FF4FD8" },
  { name: "Long Drive", emoji: "🚗", color: "#2FE6E6" },
  { name: "Weekend Plan", emoji: "🌴", color: "#CBFF3D" },
  { name: "Event", emoji: "🎪", color: "#FFC53D" },
  { name: "Chill Session", emoji: "🪩", color: "#6C2BFF" },
  { name: "Gig", emoji: "🎸", color: "#FF7A1A" },
];

/* Boost price list. Nothing is on sale yet: the prices are shown so
   organisers can plan. The wider price list (free tier, ticketing, Pro,
   business partner) lives on the Promote page as PRICING. */
export const PACKAGES: PromoPackage[] = [
  {
    tier: "spotlight",
    name: "24-Hour Boost",
    price: 49,
    days: 1,
    emoji: "⚡",
    color: "#CBFF3D",
    perks: [
      "Clearly labelled featured placement for 24 hours",
      "Top of your city's discovery feed + weekend ticker",
      "Basic view & join-request stats for that plan",
    ],
    weight: 1,
  },
  {
    tier: "trending",
    name: "7-Day Boost",
    price: 149,
    days: 7,
    emoji: "🔥",
    color: "#FF4FD8",
    perks: [
      "Everything in the 24-hour boost, for a whole week",
      "Glowing map pin across the Tricity",
      "Full performance stats — views, joins and CTR",
    ],
    weight: 2.4,
  },
];

const ROUTE_SUKHNA: [number, number][] = [
  [30.7458, 76.7863],
  [30.7444, 76.796],
  [30.7472, 76.8035],
  [30.744, 76.81],
];

const ROUTE_KASAULI: [number, number][] = [
  [30.7215, 76.695],
  [30.705, 76.756],
  [30.693, 76.812],
  [30.708, 76.868],
  [30.745, 76.899],
  [30.788, 76.901],
  [30.806, 76.86],
];

const ROUTE_MORNI: [number, number][] = [
  [30.664, 76.923],
  [30.71, 76.915],
  [30.748, 76.906],
  [30.788, 76.901],
  [30.783, 76.932],
];

/* Seed dates are anchored to IST (UTC+5:30) regardless of where the code runs,
   so "today 9:30 PM" means 9:30 PM in the Tricity whether this is evaluated in
   a UTC Worker or on a local machine. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const iso = (dayOffset: number, hour: number, min = 0) => {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  const wall = Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate() + dayOffset,
    hour,
    min,
    0,
    0,
  );
  return new Date(wall - IST_OFFSET_MS).toISOString();
};

export const EVENTS: AppEvent[] = [
  {
    id: "e1",
    title: "Rooftop Sufi & Chai Night",
    category: "House Party",
    city: "Chandigarh",
    area: "Sector 22",
    lat: 30.735,
    lng: 76.7756,
    get startsAt() {
      return iso(0, 21, 30);
    },
    host: { name: "Simran K.", initials: "SK", color: "#FF4FD8", verified: true },
    price: 0,
    capacity: 40,
    attendees: 34,
    reactions: 128,
    vibes: ["cozy", "sufi", "chai > club"],
    blurb: "Kahwa, fuzz and old Sufi vinyl on a Sector 22 rooftop. Shoes off, vibes on.",
    about: [
      "We're opening the rooftop for the last weekend of the month. Karaoke mic + a proper chai setup + someone always brings the guitar.",
      "BYO snack, we handle the drinks. Neighbours are cool if we keep it till 1 AM.",
    ],
    emoji: "🪴",
    gradient: ["#6C2BFF", "#FF4FD8"],
    live: true,
    going: ["Aarav", "Rimjhim", "Dhruv"],
    promotion: null,
  },
  {
    id: "e2",
    title: "6 AM Sukhna Sunrise Run",
    category: "Long Drive",
    city: "Chandigarh",
    area: "Sector 9 → Sukhna",
    lat: 30.744,
    lng: 76.81,
    get startsAt() {
      return iso(1, 6, 0);
    },
    host: { name: "Jaideep S.", initials: "JS", color: "#2FE6E6", verified: true },
    price: 0,
    capacity: 25,
    attendees: 18,
    reactions: 64,
    vibes: ["sunrise", "cold morning", "pit stop for poha"],
    blurb: "Convoy leaves Sector 9 at 6 sharp. Windows down, Sukhna by 6:20.",
    about: [
      "Same drill: everyone meets at the Sector 9 roundabout, we roll out at 6:00 AM sharp, chai + poha at the lake.",
      "Any car, any bike — just follow the lead car and don't overtake at the canal bridge.",
    ],
    emoji: "🌄",
    gradient: ["#FF7A1A", "#FFC53D"],
    route: ROUTE_SUKHNA,
    going: ["Kritika", "Vansh"],
    promotion: null,
  },
  {
    id: "e3",
    title: "Sundowner Sessions at Elante",
    category: "Chill Session",
    city: "Chandigarh",
    area: "Industrial Area",
    lat: 30.7653,
    lng: 76.7966,
    get startsAt() {
      return iso(0, 17, 0);
    },
    host: { name: "Tanya B.", initials: "TB", color: "#6C2BFF" },
    price: 299,
    capacity: 60,
    attendees: 52,
    reactions: 211,
    vibes: ["golden hour", "house music", "dress cute"],
    blurb: "Rooftop sundowner with a proper house set. Doors 5, sunset 6:12.",
    about: [
      "Two resident DJs trading deep house till the lights come on. Sunset at 6:12, we start the set exactly then.",
      "Cover includes one drink. Groups of 4+ get a table — claim it in chat.",
    ],
    emoji: "🌇",
    gradient: ["#FF2E86", "#FF7A1A"],
    live: true,
    going: ["Isha", "Aman", "Zoya"],
    promotion: {
      tier: "trending",
      startedAt: Date.now() - 1000 * 60 * 60 * 30,
      daysLeft: 6,
      impressions: 8412,
      clicks: 731,
      spent: 149,
    },
  },
  {
    id: "e4",
    title: "Basement Punk Night",
    category: "Gig",
    city: "Mohali",
    area: "Phase 5",
    lat: 30.729,
    lng: 76.679,
    get startsAt() {
      return iso(2, 20, 0);
    },
    host: { name: "Harsh V.", initials: "HV", color: "#FF7A1A" },
    price: 399,
    capacity: 80,
    attendees: 61,
    reactions: 187,
    vibes: ["loud", "mosh", "4 bands"],
    blurb: "Four Tricity bands, one basement, zero chill. Bring earplugs & water.",
    about: [
      "Line-up: Static Pind, Night Shift 9, Yellow Tape, and a secret headliner.",
      "Doors at 8, first set at 8:45. Tickets at the door if we don't sell out (we might).",
    ],
    emoji: "🎸",
    gradient: ["#16121F", "#6C2BFF"],
    going: ["Nikhil", "Sehaj"],
    promotion: null,
  },
  {
    id: "e5",
    title: "Sunday Reset: Brunch & Board Games",
    category: "Weekend Plan",
    city: "Chandigarh",
    area: "Sector 9",
    lat: 30.7458,
    lng: 76.7863,
    get startsAt() {
      return iso(6, 11, 30);
    },
    host: { name: "Rimjhim A.", initials: "RA", color: "#CBFF3D", verified: true },
    price: 449,
    capacity: 30,
    attendees: 22,
    reactions: 76,
    vibes: ["slow sunday", "pancakes", "catan"],
    blurb: "Pancakes, cold brew and a Catan tournament that always ends in arguments.",
    about: [
      "We book the whole back section. Potluck-style sides welcome, main course is on the hosts.",
      "New faces very welcome — this table loves meeting people who just moved to the Tricity.",
    ],
    emoji: "🥞",
    gradient: ["#CBFF3D", "#2FE6E6"],
    going: ["Manpreet", "Tanya"],
    promotion: null,
  },
  {
    id: "e6",
    title: "Bonfire & Guitar at Mansa Devi Hills",
    category: "House Party",
    city: "Panchkula",
    area: "Mansa Devi Complex",
    lat: 30.704,
    lng: 76.851,
    get startsAt() {
      return iso(1, 19, 0);
    },
    host: { name: "Prabh S.", initials: "PS", color: "#FFC53D" },
    price: 200,
    capacity: 35,
    attendees: 29,
    reactions: 98,
    vibes: ["bonfire", "acoustic", "marshmallows"],
    blurb: "Hilltop bonfire above Panchkula. Guitar circles till the fire dies.",
    about: [
      "Bring a jacket — it gets properly cold after 9. Wood, marshmallows and hot chocolate are covered.",
      "We light the fire at 7 sharp. Parking is at the lower gate, 5 min walk up.",
    ],
    emoji: "🔥",
    gradient: ["#FF7A1A", "#FF2E86"],
    going: ["Aarav", "Isha", "Harsh"],
    promotion: null,
  },
  {
    id: "e7",
    title: "Kasauli Loop — Sunday Long Drive",
    category: "Long Drive",
    city: "Mohali",
    area: "Phase 7 → Kasauli",
    lat: 30.788,
    lng: 76.901,
    get startsAt() {
      return iso(6, 5, 30);
    },
    host: { name: "Dhruv M.", initials: "DM", color: "#2FE6E6", verified: true },
    price: 0,
    capacity: 20,
    attendees: 16,
    reactions: 143,
    vibes: ["mountains", "playlist swap", "egg buns at Kalka"],
    blurb: "Roll out of Phase 7 at 5:30 AM. Kalka for breakfast, Kasauli by 9.",
    about: [
      "Full loop: Phase 7 → Kalka → Kasauli → back by 2 PM. ~230 km total.",
      "Hill rules apply — no overtaking on blind turns, we regroup at every tea stall.",
    ],
    emoji: "🚗",
    gradient: ["#2FE6E6", "#6C2BFF"],
    route: ROUTE_KASAULI,
    going: ["Vansh", "Nikhil", "Manpreet"],
    promotion: {
      tier: "trending",
      startedAt: Date.now() - 1000 * 60 * 60 * 50,
      daysLeft: 5,
      impressions: 15290,
      clicks: 1624,
      spent: 149,
    },
  },
  {
    id: "e8",
    title: "Open Mic: Spoken Word & Standup",
    category: "Event",
    city: "Chandigarh",
    area: "Sector 17",
    lat: 30.7411,
    lng: 76.7816,
    get startsAt() {
      return iso(3, 19, 30);
    },
    host: { name: "Zoya K.", initials: "ZK", color: "#FF4FD8", verified: true },
    price: 150,
    capacity: 70,
    attendees: 44,
    reactions: 87,
    vibes: ["first-timers", "5 min slots", "free entry for performers"],
    blurb: "5-minute slots, sign up at the door. Laugh, cry, or bomb — all welcome.",
    about: [
      "16 slots, first come first served. Sign-up starts at 7, first act at 7:30.",
      "This is the friendliest room in the city — hecklers get dunked on by the host.",
    ],
    emoji: "🎤",
    gradient: ["#FFC53D", "#FF2E86"],
    going: ["Kritika", "Sehaj", "Zoya"],
    promotion: null,
  },
  {
    id: "e9",
    title: "Tape Ball Cricket League",
    category: "Weekend Plan",
    city: "Mohali",
    area: "Sector 70",
    lat: 30.68,
    lng: 76.69,
    get startsAt() {
      return iso(5, 16, 0);
    },
    host: { name: "Aman G.", initials: "AG", color: "#CBFF3D" },
    price: 100,
    capacity: 48,
    attendees: 37,
    reactions: 54,
    vibes: ["6 teams", "jerseys", "gulab jamun after"],
    blurb: "6 teams, 2 overs... okay 8 overs, knockout under the floodlights.",
    about: [
      "Teams are drafted on the spot — you don't need a squad to show up.",
      "Trophies for the winners, gulab jamun for everyone. Match fee covers balls + ground.",
    ],
    emoji: "🏏",
    gradient: ["#CBFF3D", "#FFC53D"],
    going: ["Aarav", "Dhruv"],
    promotion: null,
  },
  {
    id: "e10",
    title: "Farmhouse Rave: TriCity Takeover",
    category: "House Party",
    city: "Panchkula",
    area: "Pinjore Road",
    lat: 30.664,
    lng: 76.923,
    get startsAt() {
      return iso(2, 22, 0);
    },
    host: { name: "Night Shift Co.", initials: "NS", color: "#6C2BFF", verified: true },
    price: 799,
    capacity: 220,
    attendees: 187,
    reactions: 512,
    vibes: ["warehouse set", "shuttle from CHD", "21+"],
    blurb: "One farmhouse, three rooms, shuttle from Sector 17 at 9 PM.",
    about: [
      "Room A: house. Room B: techno. Room C: desi-throwback for the real ones.",
      "Shuttle buses run both ways till 4 AM — no drinking and driving, we mean it.",
    ],
    emoji: "🪩",
    gradient: ["#6C2BFF", "#2FE6E6"],
    going: ["Aman", "Tanya", "Nikhil", "Zoya"],
    promotion: {
      tier: "trending",
      startedAt: Date.now() - 1000 * 60 * 60 * 12,
      daysLeft: 7,
      impressions: 9876,
      clicks: 1103,
      spent: 149,
    },
  },
  {
    id: "e11",
    title: "Kayaking & Breakfast at Sukhna",
    category: "Chill Session",
    city: "Chandigarh",
    area: "Sukhna Lake",
    lat: 30.744,
    lng: 76.81,
    get startsAt() {
      return iso(6, 7, 30);
    },
    host: { name: "Kritika D.", initials: "KD", color: "#2FE6E6" },
    price: 550,
    capacity: 24,
    attendees: 19,
    reactions: 61,
    vibes: ["morning water", "beginner friendly", "poha after"],
    blurb: "Guided kayak session on the lake, then poha at the stall. Life jackets provided.",
    about: [
      "No experience needed — 20 minutes of training before we push off.",
      "We're off the water by 9:30, breakfast at the lake stall right after.",
    ],
    emoji: "🛶",
    gradient: ["#2FE6E6", "#CBFF3D"],
    going: ["Rimjhim", "Isha"],
    promotion: null,
  },
  {
    id: "e12",
    title: "Sunday Flea Market Crawl",
    category: "Event",
    city: "Chandigarh",
    area: "Sector 26",
    lat: 30.747,
    lng: 76.77,
    get startsAt() {
      return iso(6, 10, 0);
    },
    host: { name: "Manpreet O.", initials: "MO", color: "#FF7A1A" },
    price: 0,
    capacity: 50,
    attendees: 31,
    reactions: 72,
    vibes: ["thrift", "vinyl", "street food"],
    blurb: "Group thrift run across Sector 26's flea market. We hit 12 stalls in 3 hours.",
    about: [
      "Budget challenge: everyone finds one gem under ₹300 and shows the group.",
      "We start at the corner stall and move clockwise — stay for the whole loop or peel off anytime.",
    ],
    emoji: "🛍️",
    gradient: ["#FF4FD8", "#FFC53D"],
    going: ["Sehaj", "Manpreet"],
    promotion: null,
  },
  {
    id: "e13",
    title: "Biker Convoy: Pinjore to Morni",
    category: "Long Drive",
    city: "Panchkula",
    area: "Pinjore → Morni Hills",
    lat: 30.783,
    lng: 76.932,
    get startsAt() {
      return iso(5, 6, 30);
    },
    host: { name: "Riderz 22", initials: "RZ", color: "#FF7A1A", verified: true },
    price: 0,
    capacity: 30,
    attendees: 24,
    reactions: 156,
    vibes: ["bikes only", "hills", "chai at Morni"],
    blurb: "Pinjore → Kalka → Morni Hills. 90 km of twisties before breakfast.",
    about: [
      "Bikes only. Full gear mandatory — no gear, no convoy, sorry not sorry.",
      "Briefing at the Pinjore bypass at 6:15, wheels roll at 6:30.",
    ],
    emoji: "🏍️",
    gradient: ["#FF7A1A", "#6C2BFF"],
    route: ROUTE_MORNI,
    going: ["Harsh", "Vansh", "Aarav"],
    promotion: null,
  },
  {
    id: "e14",
    title: "Indie House Gig: Covers & Chaos",
    category: "Gig",
    city: "Mohali",
    area: "Phase 7",
    lat: 30.7215,
    lng: 76.695,
    get startsAt() {
      return iso(4, 20, 30);
    },
    host: { name: "You", initials: "YOU", color: "#6C2BFF", verified: true },
    owned: true,
    price: 250,
    capacity: 45,
    attendees: 12,
    reactions: 33,
    vibes: ["living room gig", "sing along", "BYO snacks"],
    blurb: "Our living room, your favourite indie covers. 40 people max, mats on the floor.",
    about: [
      "We're clearing the furniture and setting up a small PA. Bring a cushion if you're picky.",
      "Set list is democratic — write requests on the board by the door.",
    ],
    emoji: "🎙️",
    gradient: ["#6C2BFF", "#FF4FD8"],
    going: ["Aarav"],
    promotion: null,
  },
  {
    id: "e15",
    title: "Morni Campfire Escape",
    category: "Weekend Plan",
    city: "Panchkula",
    area: "Morni Hills",
    lat: 30.786,
    lng: 76.936,
    get startsAt() {
      return iso(12, 17, 0);
    },
    host: { name: "You", initials: "YOU", color: "#6C2BFF", verified: true },
    owned: true,
    price: 899,
    capacity: 28,
    attendees: 7,
    reactions: 19,
    vibes: ["overnight", "tent", "no network"],
    blurb: "One night in the hills — tents, fire, and zero notification bars.",
    about: [
      "Bus leaves Panchkula at 5 PM, tents are up by 6:30. Breakfast and dinner included.",
      "Phones are optional. Someone will have a power bank if you panic.",
    ],
    emoji: "🏕️",
    gradient: ["#CBFF3D", "#FF7A1A"],
    going: ["Rimjhim", "Dhruv"],
    promotion: null,
  },
  {
    id: "e16",
    title: "Cosplay Photo Walk at Elante",
    category: "Event",
    city: "Chandigarh",
    area: "Elante Courtyard",
    lat: 30.7653,
    lng: 76.7966,
    get startsAt() {
      return iso(3, 15, 0);
    },
    host: { name: "Frame & Fuzz", initials: "FF", color: "#FF2E86" },
    price: 300,
    capacity: 55,
    attendees: 39,
    reactions: 121,
    vibes: ["cosplay", "photographers free", "golden hour shots"],
    blurb: "Cosers + photographers, one courtyard, golden hour at 5:40.",
    about: [
      "Three photographers are shooting for free — sign up for a slot in the group chat.",
      "Meet at the courtyard fountain at 3, walk route is pinned on the map.",
    ],
    emoji: "📸",
    gradient: ["#FF2E86", "#6C2BFF"],
    going: ["Tanya", "Zoya", "Isha"],
    promotion: {
      tier: "spotlight",
      startedAt: Date.now() - 1000 * 60 * 60 * 8,
      daysLeft: 1,
      impressions: 3210,
      clicks: 268,
      spent: 49,
    },
  },
];

export const NAME_POOL = [
  "Aarav",
  "Simran",
  "Jaideep",
  "Kritika",
  "Manpreet",
  "Dhruv",
  "Tanya",
  "Harsh",
  "Rimjhim",
  "Zoya",
  "Aman",
  "Prabh",
  "Nikhil",
  "Sehaj",
  "Isha",
  "Vansh",
  "Gurleen",
  "Rehan",
  "Mehak",
  "Jashan",
];

export const VIBE_POOL = [
  "main character energy",
  "no phones on the dancefloor",
  "carpool from CHD",
  "vegan options available",
  "pet friendly",
  "carpool from Mohali",
  "afters at the chai stall",
  "good for solo folks",
];

export const catOf = (c: Category) =>
  CATEGORIES.find((x) => x.name === c) ?? CATEGORIES[0];

export const fmtDate = (isoStr: string) => {
  const d = new Date(isoStr);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d
    .toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })
    .toUpperCase();
  if (same(d, today)) return `TODAY · ${time}`;
  if (same(d, tomorrow)) return `TOMORROW · ${time}`;
  return `${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }).toUpperCase()} · ${time}`;
};

export const priceLabel = (p: number) => (p === 0 ? "FREE" : `₹${p}`);

/* ---------------- eat-out: featured food places ---------------- */

export type FoodKind = "Café" | "Brunch" | "Late Night" | "Desserts" | "Street" | "Veg";

export interface FoodPlace {
  id: string;
  name: string;
  kind: FoodKind;
  city: City;
  area: string;
  costForTwo: number;
  score: number; // community score out of 5
  openTill: string;
  emoji: string;
  gradient: [string, string];
  blurb: string;
  tags: string[];
  featured?: boolean; // paid placement — Local Business Partner
}

export const FOOD_KINDS: { name: FoodKind; emoji: string }[] = [
  { name: "Café", emoji: "☕" },
  { name: "Brunch", emoji: "🥞" },
  { name: "Late Night", emoji: "🌙" },
  { name: "Desserts", emoji: "🍰" },
  { name: "Street", emoji: "🥟" },
  { name: "Veg", emoji: "🥗" },
];

export const FOOD_PLACES: FoodPlace[] = [
  {
    id: "f1",
    name: "Sector 22 Chai Circuit",
    kind: "Café",
    city: "Chandigarh",
    area: "Sector 22 market",
    costForTwo: 400,
    score: 4.7,
    openTill: "11 PM",
    emoji: "🍵",
    gradient: ["#CBFF3D", "#2FE6E6"],
    blurb: "Kahwa, cutting chai and a bench outside that turns into an open mic after 9.",
    tags: ["open mic Tuesdays", "street-side", "student crowd"],
  },
  {
    id: "f2",
    name: "Butter & Board",
    kind: "Brunch",
    city: "Chandigarh",
    area: "Sector 9",
    costForTwo: 900,
    score: 4.8,
    openTill: "11 PM",
    emoji: "🧈",
    gradient: ["#FFC53D", "#FF7A1A"],
    blurb: "Sourdough, cold brew and a patio where Sunday never quite ends.",
    tags: ["brunch till 4", "dog friendly", "patio"],
    featured: true,
  },
  {
    id: "f3",
    name: "Midnight Thali Club",
    kind: "Late Night",
    city: "Chandigarh",
    area: "Sector 17 Plaza",
    costForTwo: 550,
    score: 4.6,
    openTill: "2 AM",
    emoji: "🍛",
    gradient: ["#6C2BFF", "#FF2E86"],
    blurb: "Unlimited thali that starts serving after the clubs shut. The real after-party.",
    tags: ["after-party", "unlimited", "opens at 11 PM"],
  },
  {
    id: "f4",
    name: "Golgappa Garage",
    kind: "Street",
    city: "Chandigarh",
    area: "Industrial Area Phase 1",
    costForTwo: 250,
    score: 4.5,
    openTill: "10 PM",
    emoji: "🥟",
    gradient: ["#FF4FD8", "#FFC53D"],
    blurb: "Twenty-one waters, ₹10 a plate, and a queue that moves faster than it should.",
    tags: ["₹10 a plate", "21 waters", "queue"],
  },
  {
    id: "f5",
    name: "Sugar & Sin",
    kind: "Desserts",
    city: "Chandigarh",
    area: "Elante Courtyard",
    costForTwo: 500,
    score: 4.7,
    openTill: "11 PM",
    emoji: "🍰",
    gradient: ["#FF2E86", "#FF4FD8"],
    blurb: "Freakshakes the size of your head and a dark-chocolate slice worth the guilt.",
    tags: ["freakshakes", "late-night dessert", "photo spot"],
    featured: true,
  },
  {
    id: "f6",
    name: "Phase 5 Filter Co.",
    kind: "Café",
    city: "Mohali",
    area: "Phase 5",
    costForTwo: 350,
    score: 4.6,
    openTill: "10 PM",
    emoji: "☕",
    gradient: ["#2FE6E6", "#6C2BFF"],
    blurb: "South-Indian filter coffee, plug at every table, and no one rushes you out.",
    tags: ["wifi", "work-friendly", "filter coffee"],
  },
  {
    id: "f7",
    name: "Bucket Bao",
    kind: "Late Night",
    city: "Mohali",
    area: "Phase 7",
    costForTwo: 650,
    score: 4.5,
    openTill: "1 AM",
    emoji: "🍜",
    gradient: ["#FF7A1A", "#FF2E86"],
    blurb: "Steamed bao buckets and gaming corners — built for post-plan afters.",
    tags: ["open late", "gaming corner", "bao buckets"],
  },
  {
    id: "f8",
    name: "Tandoor Transit",
    kind: "Veg",
    city: "Mohali",
    area: "Phase 6",
    costForTwo: 700,
    score: 4.4,
    openTill: "11 PM",
    emoji: "🍢",
    gradient: ["#CBFF3D", "#FFC53D"],
    blurb: "Pure-veg tandoor buffet with long family tables and zero judgment on refills.",
    tags: ["pure veg", "buffet", "family tables"],
    featured: true,
  },
  {
    id: "f9",
    name: "Sector 70 Sweet House",
    kind: "Desserts",
    city: "Mohali",
    area: "Sector 70",
    costForTwo: 300,
    score: 4.8,
    openTill: "10:30 PM",
    emoji: "🍨",
    gradient: ["#FFC53D", "#FF4FD8"],
    blurb: "Rabri falooda in winter, hot jalebis straight out of the kadhai. Takeaway only.",
    tags: ["rabri falooda", "hot jalebi", "takeaway"],
  },
  {
    id: "f10",
    name: "Sector 5 Pancake House",
    kind: "Brunch",
    city: "Panchkula",
    area: "Sector 5 market",
    costForTwo: 600,
    score: 4.5,
    openTill: "10 PM",
    emoji: "🥞",
    gradient: ["#CBFF3D", "#FF7A1A"],
    blurb: "Stacks, waffles and cold-pressed juice for the slow-day crowd.",
    tags: ["brunch", "waffles", "juice bar"],
  },
  {
    id: "f11",
    name: "Sector 21 Chaat Bazaar",
    kind: "Street",
    city: "Panchkula",
    area: "Sector 21",
    costForTwo: 250,
    score: 4.6,
    openTill: "10 PM",
    emoji: "🌶️",
    gradient: ["#FF2E86", "#6C2BFF"],
    blurb: "One lane, nine stalls, and a pav bhaji that has fed Panchkula for 20 years.",
    tags: ["pav bhaji", "budget", "family run"],
  },
  {
    id: "f12",
    name: "Maggi Mile",
    kind: "Late Night",
    city: "Panchkula",
    area: "Morni Road",
    costForTwo: 300,
    score: 4.7,
    openTill: "1 AM",
    emoji: "🏔️",
    gradient: ["#2FE6E6", "#CBFF3D"],
    blurb: "The last stop before the hills — midnight maggi, adrak chai and a bonfire bench.",
    tags: ["midnight maggi", "hill road", "bonfire"],
  },
];
