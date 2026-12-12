import type { City } from "./data";

/* Address search for organisers placing the exact venue pin.
   Two OpenStreetMap geocoders, both keyless over CORS:
   1. Photon (photon.komoot.io) — komoot's typeahead, fast and ranking-friendly.
   2. Nominatim (nominatim.openstreetmap.org) — the OSM project's own geocoder,
      used automatically when Photon is unreachable on the organiser's network.
   The box covers the whole region — Tricity plus Kasauli, Morni, Ambala,
   Ludhiana, Shimla, Delhi NCR — so a venue, landmark, park or gurdwara outside
   the city limits still resolves. Results are ordered nearest-first from the
   selected city. */
export interface PlaceResult {
  id: string;
  name: string;
  detail: string;
  area: string;
  lat: number;
  lng: number;
  km: number;
}

interface PhotonFeature {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    locality?: string;
    city?: string;
    state?: string;
    countrycode?: string;
  };
  geometry?: { coordinates?: number[] };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimRow {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  osm_type?: string;
  osm_id?: number;
  address?: {
    house_number?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state_district?: string;
    state?: string;
  };
}

/* minLon,minLat,maxLon,maxLat — a wide regional box, not just the city. */
const REGION_BBOX = "74.60,28.40,79.20,32.90";
/* Nominatim spells the same box left,bottom,right,top → lon,lat,lon,lat */
const REGION_VIEWBOX = "74.60,28.40,79.20,32.90";

const CITY_BIAS: Record<City, [number, number]> = {
  Chandigarh: [30.7375, 76.78],
  Mohali: [30.71, 76.7],
  Panchkula: [30.695, 76.856],
};

const clean = (v?: string) => (v ?? "").trim();

/* only try Photon again after a quiet spell once it has failed once */
let photonDownAt = 0;
const PHOTON_COOLDOWN = 5 * 60_000;
let lastNominatimAt = 0;
const NOMINATIM_GAP = 1100;

/* great-circle distance in km, only used to order the dropdown */
const distanceKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
};

const finish = (out: PlaceResult[]) => {
  /* landmarks, streets and towns outside the city fall in after the nearest few */
  return out.sort((a, b) => a.km - b.km).slice(0, 8);
};

const toPlacesFromPhoton = (data: PhotonResponse, bias: [number, number]): PlaceResult[] => {
  const seen = new Set<string>();
  const out: PlaceResult[] = [];
  for (const feature of data.features ?? []) {
    const p = feature.properties ?? {};
    const coords = feature.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    if (p.countrycode && p.countrycode !== "IN") continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const street = [clean(p.housenumber), clean(p.street)].filter(Boolean).join(" ");
    const named = clean(p.name);
    const name =
      named || street || clean(p.district) || clean(p.locality) || clean(p.city) || "Dropped pin";

    const parts = [
      named ? street : "",
      clean(p.district) || clean(p.locality),
      clean(p.city),
      clean(p.state),
    ]
      .filter(Boolean)
      .filter((v) => v !== name);
    const detail = [...new Set(parts)].join(", ");

    const id = `${p.osm_type ?? "x"}${p.osm_id ?? `${lat},${lng}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      detail,
      area: clean(p.district) || clean(p.locality) || clean(p.city),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      km: distanceKm(bias[0], bias[1], lat, lng),
    });
  }
  return out;
};

const toPlacesFromNominatim = (rows: NominatimRow[], bias: [number, number]): PlaceResult[] => {
  const seen = new Set<string>();
  const out: PlaceResult[] = [];
  for (const row of rows) {
    const lat = Number(row.lat);
    const lng = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const a = row.address ?? {};
    const city = clean(a.city) || clean(a.town) || clean(a.village) || clean(a.state_district);
    const street = [clean(a.house_number), clean(a.road)].filter(Boolean).join(" ");
    const named = clean(row.name);
    const name = named || street || clean(a.suburb) || clean(a.neighbourhood) || city || "Dropped pin";
    const detail = [...new Set([street, clean(a.suburb) || clean(a.neighbourhood), city, clean(a.state)])]
      .filter(Boolean)
      .filter((v) => v !== name)
      .join(", ");
    const id = `${row.osm_type ?? "x"}${row.osm_id ?? `${lat},${lng}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name,
      detail,
      area: clean(a.suburb) || clean(a.neighbourhood) || city,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      km: distanceKm(bias[0], bias[1], lat, lng),
    });
  }
  return out;
};

/* each lookup gets its own short leash so one dead host can't stall the box */
const attempt = (parent: AbortSignal, ms: number) => {
  const ctrl = new AbortController();
  const forward = () => ctrl.abort();
  parent.addEventListener("abort", forward);
  const timer = setTimeout(() => ctrl.abort(), ms);
  const done = () => {
    clearTimeout(timer);
    parent.removeEventListener("abort", forward);
  };
  return { signal: ctrl.signal, done };
};

const askPhoton = async (q: string, bias: [number, number], parent: AbortSignal) => {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "10");
  url.searchParams.set("lang", "en");
  url.searchParams.set("bbox", REGION_BBOX);
  url.searchParams.set("lat", String(bias[0]));
  url.searchParams.set("lon", String(bias[1]));
  const { signal, done } = attempt(parent, 3000);
  try {
    const res = await fetch(url.toString(), { signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`photon ${res.status}`);
    return toPlacesFromPhoton((await res.json()) as PhotonResponse, bias);
  } finally {
    done();
  }
};

const askNominatim = async (q: string, bias: [number, number], parent: AbortSignal) => {
  /* their usage policy asks for at most one call a second */
  const wait = lastNominatimAt + NOMINATIM_GAP - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatimAt = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "10");
  url.searchParams.set("accept-language", "en");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("viewbox", REGION_VIEWBOX);
  url.searchParams.set("bounded", "0");
  const { signal, done } = attempt(parent, 5000);
  try {
    const res = await fetch(url.toString(), { signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`nominatim ${res.status}`);
    return toPlacesFromNominatim((await res.json()) as NominatimRow[], bias);
  } finally {
    done();
  }
};

export async function searchPlaces(
  query: string,
  opts: { city?: City; signal?: AbortSignal } = {},
): Promise<PlaceResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];

  const ctrl = new AbortController();
  const forwardAbort = () => ctrl.abort();
  opts.signal?.addEventListener("abort", forwardAbort);
  /* a stuck search must never hold the pin hostage — give up after 8s */
  const giveUp = setTimeout(() => ctrl.abort(), 8000);
  const bias = CITY_BIAS[(opts.city ?? "Chandigarh") as City] ?? CITY_BIAS.Chandigarh;

  try {
    if (Date.now() - photonDownAt > PHOTON_COOLDOWN) {
      try {
        const found = await askPhoton(q, bias, ctrl.signal);
        return finish(found);
      } catch (e) {
        /* a cancelled search is not an outage */
        if (opts.signal?.aborted) throw e;
        photonDownAt = Date.now();
      }
    }
    const fallback = await askNominatim(q, bias, ctrl.signal);
    return finish(fallback);
  } finally {
    clearTimeout(giveUp);
    opts.signal?.removeEventListener("abort", forwardAbort);
  }
}
