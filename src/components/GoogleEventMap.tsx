import { useEffect, useRef, useState } from "react";
import { catOf, type AppEvent } from "../data";

/* Google Maps JavaScript API — free for the first 10,000 map loads a month.
   It only works with a Google Cloud key, so the site falls back to the
   OpenStreetMap map when VITE_GOOGLE_MAPS_KEY is empty. */
export const G_KEY = (((import.meta as any).env?.VITE_GOOGLE_MAPS_KEY as string | undefined) ?? "").trim();
export const USING_GOOGLE = G_KEY.length > 0;

/* Google reports a missing key, a blocked address or a switched-off API through
   window.gm_authFailure. The board then hands itself back to the
   OpenStreetMap tiles, so a bad key never leaves an empty grey box. */
let googleBroken = false;
const brokenSubs = new Set<() => void>();

export function googleMapsBroken(): boolean {
  return googleBroken;
}

/** Subscribe to the refused-key state; for React's useSyncExternalStore. */
export function subscribeGoogleBroken(cb: () => void): () => void {
  brokenSubs.add(cb);
  return () => {
    brokenSubs.delete(cb);
  };
}

export function onGoogleBroken(cb: () => void): () => void {
  return subscribeGoogleBroken(cb);
}

export function markGoogleBroken(): void {
  if (googleBroken) return;
  googleBroken = true;
  apiPromise = null;
  for (const cb of brokenSubs) cb();
}

if (typeof window !== "undefined") {
  (window as any).gm_authFailure = () => markGoogleBroken();
  /* A switched-off API, an unbilled project or a blocked key reach the page as
     a thrown "Google Maps JavaScript API error", not as gm_authFailure. */
  const watch = (text: string) => {
    if (/Google Maps JavaScript API error/i.test(text)) markGoogleBroken();
  };
  window.addEventListener("error", (event) => watch(`${event.message ?? ""}`));
  window.addEventListener("unhandledrejection", (event) => {
    const reason = (event as PromiseRejectionEvent).reason as { message?: string } | undefined;
    watch(`${reason?.message ?? reason ?? ""}`);
  });
}

/* keep the board on the Tricity — you can't drift off into Punjab */
export const TRICITY = { north: 31.0, south: 30.46, east: 77.06, west: 76.45 };
export const CENTRE = { lat: 30.7235, lng: 76.79 };

type G = any;
type Props = {
  events: AppEvent[];
  activeId?: string | null;
  onPick?: (id: string) => void;
  fit?: boolean;
  interactive?: boolean;
  panToActive?: boolean;
  className?: string;
};

let apiPromise: Promise<G> | null = null;

/* load the script once, for every map on the page */
export function loadGoogleMaps(key: string): Promise<G> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<G>((resolve, reject) => {
    const w = window as any;
    if (w.google?.maps?.marker) {
      resolve(w.google);
      return;
    }
    const cb = `__addaGmaps${Date.now()}`;
    w[cb] = () => {
      delete w[cb];
      if (w.google?.maps) resolve(w.google);
      else reject(new Error("Google Maps did not load"));
    };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      key,
    )}&v=weekly&libraries=marker&callback=${cb}`;
    s.async = true;
    s.onerror = () => reject(new Error("Google Maps could not be reached"));
    document.head.appendChild(s);
  }).catch((err) => {
    apiPromise = null;
    markGoogleBroken();
    throw err;
  });
  return apiPromise;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function GoogleEventMap({
  events,
  activeId,
  onPick,
  fit = true,
  interactive = true,
  panToActive = false,
  className = "",
}: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<G>(null);
  const markersRef = useRef<Record<string, G>>({});
  const youRef = useRef<G>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const fitAllRef = useRef<() => void>(() => {});
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [locMsg, setLocMsg] = useState("");

  /* frame every pin */
  const fitAll = (g: G, map: G) => {
    const list = eventsRef.current;
    if (!map || list.length === 0) return;
    if (list.length === 1) {
      map.setCenter({ lat: list[0].lat, lng: list[0].lng });
      map.setZoom(14);
      return;
    }
    const bounds = new g.maps.LatLngBounds();
    for (const e of list) bounds.extend({ lat: e.lat, lng: e.lng });
    map.fitBounds(bounds, 48);
  };
  fitAllRef.current = () => {
    const map = mapRef.current;
    const g = (window as any).google as G;
    if (map && g) fitAll(g, map);
  };

  /* create the map once */
  useEffect(() => {
    let dead = false;
    const el = elRef.current;
    if (!el) return;

    loadGoogleMaps(G_KEY)
      .then((g) => {
        if (dead || !el) return;
        /* a fresh child node each mount — Google refuses to start twice on one
           node, which React StrictMode would otherwise do in development */
        const host = document.createElement("div");
        host.style.cssText = "width:100%;height:100%";
        el.appendChild(host);
        const map = new g.maps.Map(host, {
          mapId: "DEMO_MAP_ID",
          center: CENTRE,
          zoom: 11,
          disableDefaultUI: true,
          zoomControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          clickableIcons: false,
          gestureHandling: interactive ? "cooperative" : "none",
          restriction: {
            latLngBounds: TRICITY,
            strictBounds: false,
          },
        });
        mapRef.current = map;
        /* tapping empty map closes the panel of the pin you had open */
        map.addListener("click", () => pickRef.current?.(""));
        fitAll(g, map);
        setStatus("ok");
        /* a map that never paints keeps the board empty; after 8 s of silence
           hand the board to the OpenStreetMap tiles */
        let painted = false;
        map.addListener("tilesloaded", () => {
          painted = true;
        });
        window.setTimeout(() => {
          if (!painted && !dead) markGoogleBroken();
        }, 8000);
      })
      .catch(() => {
        markGoogleBroken();
        if (!dead) setStatus("error");
      });

    return () => {
      dead = true;
      markersRef.current = {};
      youRef.current = null;
      mapRef.current = null;
      /* the map node (and the whole map) goes with the child we added */
      if (el) el.replaceChildren();
    };
  }, [interactive]);

  /* pins whenever the event list changes */
  useEffect(() => {
    const map = mapRef.current;
    const g = (window as any).google as G;
    if (!map || !g || status !== "ok") return;

    for (const id of Object.keys(markersRef.current)) {
      markersRef.current[id].map = null;
    }
    markersRef.current = {};

    for (const e of events) {
      const cat = catOf(e.category);
      const wrap = document.createElement("div");
      wrap.className = "pin-wrap";
      wrap.dataset.id = e.id;
      wrap.innerHTML = `${e.live ? '<span class="pin-ring"></span>' : ""}
        <span class="pin" style="background:${cat.color}">${e.emoji}</span>
        <span class="pin-label">${esc(e.title)}</span>`;
      const marker = new g.maps.marker.AdvancedMarkerElement({
        map,
        position: { lat: e.lat, lng: e.lng },
        title: e.title,
        content: wrap,
        gmpClickable: true,
        zIndex: e.live ? 20 : 10,
      });
      marker.addListener("click", () => pickRef.current?.(e.id));
      markersRef.current[e.id] = marker;
    }
  }, [events, status]);

  /* frame all events (only when the set of ids changes) */
  const sig = events.map((e) => e.id).join(",");
  useEffect(() => {
    const map = mapRef.current;
    const g = (window as any).google as G;
    if (!map || !g || !fit || status !== "ok") return;
    fitAll(g, map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, fit, status]);

  /* highlight + follow the active card */
  useEffect(() => {
    const el = elRef.current;
    if (el) {
      el.querySelectorAll<HTMLElement>(".pin-wrap").forEach((node) => {
        node.classList.toggle("is-active", node.dataset.id === activeId);
      });
    }
    const map = mapRef.current;
    const marker = activeId ? markersRef.current[activeId] : null;
    if (map && marker && panToActive && marker.position) {
      map.panTo(marker.position);
    }
  }, [activeId, panToActive]);

  /* permission is asked only on tap; the spot stays on screen and is not sent */
  const locate = () => {
    if (!navigator.geolocation) {
      setLocMsg("This browser cannot share a location");
      return;
    }
    setLocMsg("finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const map = mapRef.current;
        const g = (window as any).google as G;
        if (!map || !g) return;
        const at = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const dot = document.createElement("div");
        dot.className = "you-dot";
        dot.title = "You are here — not saved";
        if (youRef.current) youRef.current.map = null;
        youRef.current = new g.maps.marker.AdvancedMarkerElement({
          map,
          position: at,
          content: dot,
          title: "You are here — not saved",
          zIndex: 40,
        });
        map.setCenter(at);
        map.setZoom(14);
        const inside =
          at.lat <= TRICITY.north &&
          at.lat >= TRICITY.south &&
          at.lng <= TRICITY.east &&
          at.lng >= TRICITY.west;
        setLocMsg(inside ? "" : "You're outside the Tricity — the board stays put");
        window.setTimeout(() => setLocMsg(""), 5000);
      },
      (err) => {
        setLocMsg(err.code === 1 ? "Location was not shared" : "Could not find you — try again");
        window.setTimeout(() => setLocMsg(""), 5000);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  };

  /* no key or a blocked script: say so instead of showing an empty box */
  if (status === "error") {
    return (
      <div className={`grid h-full w-full place-items-center bg-paper2 p-4 ${className}`}>
        <p className="max-w-[320px] text-center text-xs text-inksoft">
          The Google map did not load. Check the key and that it is allowed on this web address.
        </p>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full ${className}`}>
      {status === "loading" && (
        <div className="absolute inset-0 z-[400] grid place-items-center bg-paper2">
          <p className="font-mono text-[10px] font-bold text-inksoft">loading the map…</p>
        </div>
      )}
      <div
        ref={elRef}
        className={`h-full w-full ${interactive ? "" : "pointer-events-none"}`}
        aria-label="Tricity event map"
      />
      {interactive && (
        <div className="map-ctl absolute top-3 right-3 z-[500]">
          <button
            type="button"
            className="map-ctl-btn"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => mapRef.current?.setZoom((mapRef.current?.getZoom() ?? 11) + 1)}
          >
            +
          </button>
          <button
            type="button"
            className="map-ctl-btn"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => mapRef.current?.setZoom((mapRef.current?.getZoom() ?? 11) - 1)}
          >
            −
          </button>
          <button
            type="button"
            className="map-ctl-btn is-violet"
            title="Fit all events"
            aria-label="Fit all events"
            onClick={() => fitAllRef.current()}
          >
            ◎
          </button>
          <button
            type="button"
            className={`map-ctl-btn ${locMsg ? "is-lime" : ""}`}
            title="Use my location (asks the browser, nothing is saved)"
            aria-label="Use my location"
            onClick={locate}
          >
            📍
          </button>
        </div>
      )}
      {interactive && locMsg && (
        <p className="map-floating-panel absolute top-3 right-16 z-[500] max-w-[220px] font-mono text-[10px] font-bold">
          {locMsg}
        </p>
      )}
    </div>
  );
}
