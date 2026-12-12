/* Curated Tricity landmarks used by the map's "zoom in" layer.
   Kept local on purpose: no POI API key, no rate limits, and the set stays
   small enough to cluster legibly. Coordinates are approximate. */

export type LandmarkKind = "restaurant" | "hospital" | "park" | "mall";

export interface Landmark {
  id: string;
  name: string;
  kind: LandmarkKind;
  area: string;
  city: "Chandigarh" | "Mohali" | "Panchkula";
  lat: number;
  lng: number;
  detail: string;
}

export const LANDMARK_META: Record<LandmarkKind, { label: string; emoji: string; color: string }> = {
  restaurant: { label: "Restaurant", emoji: "🍽️", color: "#FF7A1A" },
  hospital: { label: "Hospital", emoji: "🏥", color: "#FF2E86" },
  park: { label: "Park", emoji: "🌳", color: "#CBFF3D" },
  mall: { label: "Mall", emoji: "🛍️", color: "#6C2BFF" },
};

export const LANDMARKS: Landmark[] = [
  /* ---- Chandigarh · malls ---- */
  {
    id: "lm-elante",
    name: "Elante Mall",
    kind: "mall",
    area: "Industrial Area Phase 1",
    city: "Chandigarh",
    lat: 30.7058,
    lng: 76.801,
    detail: "The big one — PVR, a food court, brand stores and a courtyard people treat as a meeting point.",
  },
  {
    id: "lm-s17-plaza",
    name: "Sector 17 Plaza",
    kind: "mall",
    area: "Sector 17",
    city: "Chandigarh",
    lat: 30.741,
    lng: 76.782,
    detail: "Open-air shopping plaza: stores on both sides, street vendors in the middle, fountains at dusk.",
  },
  {
    id: "lm-s34-emporium",
    name: "Sector 34 Emporium",
    kind: "mall",
    area: "Sector 34",
    city: "Chandigarh",
    lat: 30.7272,
    lng: 76.7718,
    detail: "Handicrafts and government emporia — good for gifts, easiest parking in the city.",
  },
  {
    id: "lm-dlf-itpark",
    name: "DLF City Centre",
    kind: "mall",
    area: "IT Park, Kishangarh",
    city: "Chandigarh",
    lat: 30.723,
    lng: 76.795,
    detail: "Multiplex and food court right at the IT Park gate — busy on weekday evenings.",
  },
  /* ---- Chandigarh · parks ---- */
  {
    id: "lm-rose-garden",
    name: "Rose Garden",
    kind: "park",
    area: "Sector 17",
    city: "Chandigarh",
    lat: 30.746,
    lng: 76.787,
    detail: "1,600 rose varieties, shaded benches and the best sunset angle in Sector 17.",
  },
  {
    id: "lm-leisure-valley",
    name: "Leisure Valley",
    kind: "park",
    area: "Sector 10",
    city: "Chandigarh",
    lat: 30.752,
    lng: 76.786,
    detail: "Long lawns running through the city; walkers before 8 AM, picnics after 5 PM.",
  },
  {
    id: "lm-bougainvillea",
    name: "Bougainvillea Garden",
    kind: "park",
    area: "Sector 3",
    city: "Chandigarh",
    lat: 30.758,
    lng: 76.7905,
    detail: "Quiet loop of bougainvillea arches and hedges — best at sunrise, almost empty otherwise.",
  },
  {
    id: "lm-sukhna-garden",
    name: "Sukhna Lake Garden",
    kind: "park",
    area: "Sector 1",
    city: "Chandigarh",
    lat: 30.744,
    lng: 76.81,
    detail: "Lakeside promenade, paddle boats, and poha-chai stalls along the walking track.",
  },
  {
    id: "lm-botanical",
    name: "Botanical Garden",
    kind: "park",
    area: "Sector 42",
    city: "Chandigarh",
    lat: 30.721,
    lng: 76.746,
    detail: "Medicinal plants, a small lake and very few people — the calm end of the city.",
  },
  /* ---- Chandigarh · hospitals ---- */
  {
    id: "lm-pgimer",
    name: "PGIMER",
    kind: "hospital",
    area: "Sector 12",
    city: "Chandigarh",
    lat: 30.761,
    lng: 76.776,
    detail: "24×7 emergency and trauma care. The reference hospital for the whole Tricity.",
  },
  {
    id: "lm-gmch-32",
    name: "Govt. Medical College & Hospital",
    kind: "hospital",
    area: "Sector 32",
    city: "Chandigarh",
    lat: 30.748,
    lng: 76.777,
    detail: "24×7 emergency; one of the busiest casualty wards in the region.",
  },
  /* ---- Chandigarh · restaurants ---- */
  {
    id: "lm-s22-market",
    name: "Sector 22 Market",
    kind: "restaurant",
    area: "Sector 22",
    city: "Chandigarh",
    lat: 30.735,
    lng: 76.777,
    detail: "Chai, kulcha and a bench outside that turns into an open mic after 9.",
  },
  {
    id: "lm-coffee-house",
    name: "Indian Coffee House",
    kind: "restaurant",
    area: "Sector 17",
    city: "Chandigarh",
    lat: 30.7405,
    lng: 76.781,
    detail: "Filter coffee and dosa at old-school prices; cash only, always full.",
  },
  {
    id: "lm-backpackers",
    name: "Backpackers Café",
    kind: "restaurant",
    area: "Sector 9",
    city: "Chandigarh",
    lat: 30.746,
    lng: 76.786,
    detail: "All-day breakfast, big tables and plug points — laptop-friendly till late.",
  },
  {
    id: "lm-virgin-courtyard",
    name: "Virgin Courtyard",
    kind: "restaurant",
    area: "Sector 7",
    city: "Chandigarh",
    lat: 30.753,
    lng: 76.784,
    detail: "Courtyard Italian; book ahead on weekends, the garden tables go first.",
  },
  {
    id: "lm-s35-market",
    name: "Sector 35 Market",
    kind: "restaurant",
    area: "Sector 35",
    city: "Chandigarh",
    lat: 30.723,
    lng: 76.768,
    detail: "Momo stalls, rolls and late-night parathas — the after-everything stop.",
  },
  /* ---- Mohali · malls ---- */
  {
    id: "lm-north-country",
    name: "North Country Mall",
    kind: "mall",
    area: "Sector 79, Kharar",
    city: "Mohali",
    lat: 30.704,
    lng: 76.721,
    detail: "Cinema, food court and a big-format store — the Mohali side's main indoor plan.",
  },
  {
    id: "lm-vr-punjab",
    name: "VR Punjab",
    kind: "mall",
    area: "Airport Road",
    city: "Mohali",
    lat: 30.685,
    lng: 76.728,
    detail: "Large mall on the Airport Road with a multiplex and a decent evening food court.",
  },
  /* ---- Mohali · hospitals ---- */
  {
    id: "lm-fortis",
    name: "Fortis Hospital",
    kind: "hospital",
    area: "Phase 8",
    city: "Mohali",
    lat: 30.707,
    lng: 76.719,
    detail: "Private multi-speciality with 24×7 emergency and ambulance service.",
  },
  {
    id: "lm-max-mohali",
    name: "Max Super Speciality",
    kind: "hospital",
    area: "Phase 6",
    city: "Mohali",
    lat: 30.696,
    lng: 76.733,
    detail: "Private hospital with a 24×7 emergency wing just off the Phase 6 roundabout.",
  },
  {
    id: "lm-civil-mohali",
    name: "Civil Hospital Mohali",
    kind: "hospital",
    area: "Phase 6",
    city: "Mohali",
    lat: 30.706,
    lng: 76.702,
    detail: "Government hospital — emergency and OPD, cheapest option in the district.",
  },
  /* ---- Mohali · parks ---- */
  {
    id: "lm-botanical-91",
    name: "Mohali Botanical Garden",
    kind: "park",
    area: "Sector 91",
    city: "Mohali",
    lat: 30.683,
    lng: 76.748,
    detail: "Wide walking loops and a lake; the quietest green space on this side.",
  },
  {
    id: "lm-phase3b2-park",
    name: "Phase 3B2 Park",
    kind: "park",
    area: "Phase 3B2",
    city: "Mohali",
    lat: 30.71,
    lng: 76.705,
    detail: "Neighbourhood park with a jogging track and a small open-air gym.",
  },
  /* ---- Mohali · restaurants ---- */
  {
    id: "lm-phase5-market",
    name: "Phase 5 Market",
    kind: "restaurant",
    area: "Phase 5",
    city: "Mohali",
    lat: 30.727,
    lng: 76.681,
    detail: "Coffee, chaat and the market square where most Phase 5 plans start.",
  },
  {
    id: "lm-phase7-food",
    name: "Phase 7 Food Street",
    kind: "restaurant",
    area: "Phase 7",
    city: "Mohali",
    lat: 30.719,
    lng: 76.694,
    detail: "Tandoor, momos and shawarma counters packed into one stretch of road.",
  },
  {
    id: "lm-s70-market",
    name: "Sector 70 Market",
    kind: "restaurant",
    area: "Sector 70",
    city: "Mohali",
    lat: 30.681,
    lng: 76.69,
    detail: "Sweet shops, dhabas and a chaat corner that stays busy till 10.",
  },
  /* ---- Panchkula · hospitals ---- */
  {
    id: "lm-alchemist",
    name: "Alchemist Hospital",
    kind: "hospital",
    area: "Sector 21",
    city: "Panchkula",
    lat: 30.684,
    lng: 76.86,
    detail: "Multi-speciality hospital with a 24×7 emergency and ICU.",
  },
  {
    id: "lm-civil-pkl",
    name: "Civil Hospital Panchkula",
    kind: "hospital",
    area: "Sector 6",
    city: "Panchkula",
    lat: 30.691,
    lng: 76.857,
    detail: "Government hospital for emergencies and OPD; expect queues in the morning.",
  },
  /* ---- Panchkula · parks ---- */
  {
    id: "lm-cactus",
    name: "Cactus Garden",
    kind: "park",
    area: "Sector 5",
    city: "Panchkula",
    lat: 30.7,
    lng: 76.856,
    detail: "Thousands of cacti in landscaped beds; lit up after dark, free to walk through.",
  },
  {
    id: "lm-yavnika",
    name: "Yavnika Park",
    kind: "park",
    area: "Sector 5",
    city: "Panchkula",
    lat: 30.693,
    lng: 76.861,
    detail: "Terraced garden with a fountain and a long walking loop — nice at golden hour.",
  },
  {
    id: "lm-tau-devi-lal",
    name: "Tau Devi Lal Park",
    kind: "park",
    area: "Sector 22",
    city: "Panchkula",
    lat: 30.695,
    lng: 76.852,
    detail: "Big open park with cricket nets and enough space for a group to spread out.",
  },
  {
    id: "lm-pinjore-gardens",
    name: "Yadavindra Gardens",
    kind: "park",
    area: "Pinjore",
    city: "Panchkula",
    lat: 30.795,
    lng: 76.917,
    detail: "Mughal-style terraced gardens on the Pinjore road — a proper stop before Morni.",
  },
  {
    id: "lm-tikkar-taal",
    name: "Tikkar Taal",
    kind: "park",
    area: "Morni Hills",
    city: "Panchkula",
    lat: 30.75,
    lng: 76.96,
    detail: "Three connected hill lakes above Morni; the usual photo stop on the loop.",
  },
  /* ---- Panchkula · restaurants ---- */
  {
    id: "lm-s8-market-pkl",
    name: "Sector 8 Market",
    kind: "restaurant",
    area: "Sector 8",
    city: "Panchkula",
    lat: 30.693,
    lng: 76.865,
    detail: "Cafés, bakeries and chaat counters around a small central square.",
  },
  {
    id: "lm-s11-market-pkl",
    name: "Sector 11 Market",
    kind: "restaurant",
    area: "Sector 11",
    city: "Panchkula",
    lat: 30.689,
    lng: 76.856,
    detail: "Late-night parathas and chinese stalls — busiest after 9 PM.",
  },
];

/* great-circle distance in metres */
export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371e3;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export const fmtDistance = (m: number): string =>
  m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`;

/* landmarks sorted by distance from a point, capped */
export function landmarksNear(lat: number, lng: number, maxKm = 5, limit = 12) {
  return LANDMARKS.map((lm) => ({ lm, d: distanceM(lat, lng, lm.lat, lm.lng) }))
    .filter((x) => x.d <= maxKm * 1000)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit);
}
