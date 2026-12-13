import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { catOf, type AppEvent } from "../data";
import { distanceM, fmtDistance, LANDMARK_META, LANDMARKS, type Landmark } from "../landmarks";
import {
  GoogleEventMap,
  googleMapsBroken,
  subscribeGoogleBroken,
  USING_GOOGLE,
} from "./GoogleEventMap";

/* landmarks only appear once you've zoomed in this far, so the board stays a board */
const LANDMARK_ZOOM = 14;
const LANDMARK_LABEL_ZOOM = 15;
const CLUSTER_CELL = 66; // px at the current zoom before markers get grouped

/* A quiet basemap — the pins carry the colour. OpenStreetMap tiles need no key
   and no account. (CARTO now answers keyless requests with "API KEY REQUIRED"
   tiles, so it is no longer used.) */
const TILES = () => "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
/* the one basemap is light, so dark mode dims it instead of blinding you */
const TILE_FILTER = "invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9)";

const isDark = () =>
  typeof document !== "undefined" && document.documentElement.classList.contains("dark");

/* keep the board on the Tricity — you can't drift off into Punjab */
const TRICITY_BOUNDS = L.latLngBounds([30.46, 76.45], [31.0, 77.06]);
const TILE_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface Props {
  events: AppEvent[];
  activeId?: string | null;
  onPick?: (id: string) => void;
  fit?: boolean;
  interactive?: boolean;
  panToActive?: boolean;
  className?: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function EventMap(props: Props) {
  /* Google Maps draws the board while its key works. A key that Google refuses
     (bad key, blocked address, API switched off) hands the board back to the
     OpenStreetMap tiles instead of leaving an empty box. */
  const broken = useSyncExternalStore(subscribeGoogleBroken, googleMapsBroken, () => false);
  if (USING_GOOGLE && !broken) return <GoogleEventMap {...props} />;
  return <LeafletEventMap {...props} />;
}

function LeafletEventMap({
  events,
  activeId,
  onPick,
  fit = true,
  interactive = true,
  panToActive = false,
  className = "",
}: Props) {
  const [wheelZoom, setWheelZoom] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [zoom, setZoom] = useState(11);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [landmarkId, setLandmarkId] = useState<string | null>(null);
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupRef = useRef<L.LayerGroup | null>(null);
  const lmGroupRef = useRef<L.LayerGroup | null>(null);
  const pinsRef = useRef<Record<string, L.Marker>>({});
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const fitAllRef = useRef<() => void>(() => {});
  const youRef = useRef<L.CircleMarker | null>(null);
  const [locMsg, setLocMsg] = useState("");

  fitAllRef.current = () => {
    const map = mapRef.current;
    const list = eventsRef.current;
    if (!map || list.length === 0) return;
    map.fitBounds(
      L.latLngBounds(list.map((e) => [e.lat, e.lng] as [number, number])).pad(0.3),
      { animate: true, maxZoom: 12 },
    );
  };

  /* create the map once */
  useEffect(() => {
    const el = elRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      zoomControl: false,
      /* the wheel only zooms once you've clicked the map, so scrolling a page
         past it never hijacks the scroll */
      scrollWheelZoom: false,
      dragging: interactive,
      doubleClickZoom: interactive,
      keyboard: interactive,
      maxBounds: TRICITY_BOUNDS,
      maxBoundsViscosity: 0.9,
      minZoom: 10,
      attributionControl: true,
    });
    map.setView([30.7235, 76.79], 11);
    map.attributionControl.setPrefix(false);

    const tiles = L.tileLayer(TILES(), {
      maxZoom: 19,
      attribution: TILE_ATTR,
    }).addTo(map);

    /* follow the theme toggle instead of staying bright in dark mode */
    const swap = () => {
      const pane = tiles.getContainer();
      if (pane) pane.style.filter = isDark() ? TILE_FILTER : "";
    };
    swap();
    const themeWatch = new MutationObserver(swap);
    themeWatch.observe(document.documentElement, { attributeFilter: ["class"] });

    groupRef.current = L.layerGroup().addTo(map);
    lmGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setZoom(map.getZoom());
    const onZoom = () => setZoom(map.getZoom());
    map.on("zoomend", onZoom);
    /* tapping empty map dismisses the landmark card */
    map.on("click", () => setLandmarkId(null));

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      themeWatch.disconnect();
      map.off("zoomend", onZoom);
      map.remove();
      mapRef.current = null;
      groupRef.current = null;
      lmGroupRef.current = null;
      pinsRef.current = {};
      youRef.current = null;
    };
  }, [interactive]);

  /* the scroll wheel only zooms while the mouse button on the pad is on */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (wheelZoom && interactive) map.scrollWheelZoom.enable();
    else map.scrollWheelZoom.disable();
  }, [wheelZoom, interactive]);

  /* pins whenever the event list changes — no route lines are drawn */
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    group.clearLayers();
    pinsRef.current = {};

    for (const e of events) {
      const cat = catOf(e.category);
      const bg = cat.color;
      const html = `<div class="pin-wrap" data-id="${e.id}">
        ${e.live ? '<span class="pin-ring"></span>' : ""}
        <span class="pin" style="background:${bg}">${e.emoji}</span>
        <span class="pin-label">${esc(e.title)}</span>
      </div>`;
      const marker = L.marker([e.lat, e.lng], {
        icon: L.divIcon({ className: "", html, iconSize: [42, 42], iconAnchor: [21, 21] }),
        title: e.title,
        riseOnHover: true,
      }).addTo(group);
      marker.on("click", () => pickRef.current?.(e.id));
      pinsRef.current[e.id] = marker;
    }
  }, [events]);

  /* landmarks — only once zoomed in, grouped into pixel-grid clusters */
  useEffect(() => {
    const map = mapRef.current;
    const group = lmGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (!interactive || !showLandmarks || zoom < LANDMARK_ZOOM) return;

    const focus = events.find((e) => e.id === activeId) ?? null;
    const labelled = zoom >= LANDMARK_LABEL_ZOOM;

    /* one grid cell = one marker; more than one landmark in a cell becomes a
       cluster bubble, so a dense market doesn't turn into a pile of icons */
    const cells = new Map<string, Landmark[]>();
    for (const lm of LANDMARKS) {
      const p = map.project([lm.lat, lm.lng], zoom);
      const key = `${Math.floor(p.x / CLUSTER_CELL)}:${Math.floor(p.y / CLUSTER_CELL)}`;
      const bucket = cells.get(key);
      if (bucket) bucket.push(lm);
      else cells.set(key, [lm]);
    }

    for (const list of cells.values()) {
      if (list.length > 1) {
        const n = list.length;
        const center = L.latLng(
          list.reduce((s, l) => s + l.lat, 0) / n,
          list.reduce((s, l) => s + l.lng, 0) / n,
        );
        const kinds = Array.from(new Set(list.map((l) => l.kind)));
        const dots = kinds
          .map((k) => `<span style="background:${LANDMARK_META[k].color}">${LANDMARK_META[k].emoji}</span>`)
          .join("");
        const cluster = L.marker(center, {
          icon: L.divIcon({
            className: "",
            html: `<div class="lm-cluster"><b>${n}</b><span class="lm-cluster-kinds">${dots}</span></div>`,
            iconSize: [42, 42],
            iconAnchor: [21, 21],
          }),
          title: `${n} landmarks here — tap to zoom in`,
          riseOnHover: true,
          zIndexOffset: 250,
        }).addTo(group);
        cluster.on("click", () => {
          map.fitBounds(
            L.latLngBounds(list.map((l) => [l.lat, l.lng] as [number, number])).pad(0.2),
            { animate: true, maxZoom: 17 },
          );
        });
        continue;
      }

      const lm = list[0];
      const meta = LANDMARK_META[lm.kind];
      /* distance to the event you're looking at, not to nowhere */
      const near = focus ? distanceM(focus.lat, focus.lng, lm.lat, lm.lng) : null;
      const subtitle = near != null && near <= 4000 ? ` · ${fmtDistance(near)}` : "";
      const marker = L.marker([lm.lat, lm.lng], {
        icon: L.divIcon({
          className: "",
          html: `<div class="lm-pin" data-lm="${lm.id}">
            <span class="lm-dot" style="background:${meta.color}">${meta.emoji}</span>
            <span class="lm-label${labelled ? " is-on" : ""}">${esc(lm.name)}${subtitle}</span>
          </div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        title: `${lm.name} — ${meta.label}`,
        riseOnHover: true,
        zIndexOffset: 200,
      }).addTo(group);
      marker.on("click", () => setLandmarkId(lm.id));
    }
  }, [interactive, showLandmarks, zoom, events, activeId]);

  /* the landmark card can't outlive its layer */
  useEffect(() => {
    if (!showLandmarks || zoom < LANDMARK_ZOOM) setLandmarkId(null);
  }, [showLandmarks, zoom]);

  /* highlight the tapped landmark */
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>(".lm-pin").forEach((node) => {
      node.classList.toggle("is-active", node.dataset.lm === landmarkId);
    });
  }, [landmarkId, zoom, showLandmarks]);

  /* frame all events (only when the set of ids changes) */
  const sig = events.map((e) => e.id).join(",");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fit || events.length === 0) return;
    const bounds = L.latLngBounds(events.map((e) => [e.lat, e.lng] as [number, number]));
    map.fitBounds(bounds.pad(0.3), { animate: true, maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, fit]);

  /* highlight + follow the active card */
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>(".pin-wrap").forEach((node) => {
      node.classList.toggle("is-active", node.dataset.id === activeId);
    });
    if (activeId && panToActive) {
      const m = pinsRef.current[activeId];
      if (m) mapRef.current?.panTo(m.getLatLng(), { animate: true, duration: 0.5 });
    }
  }, [activeId, panToActive]);

  /* The browser asks for permission only when this control is tapped, and the
     position is used on screen only — it is never sent to the server. */
  const locate = () => {
    if (!navigator.geolocation) {
      setLocMsg("This browser cannot share a location");
      return;
    }
    setLocMsg("finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const map = mapRef.current;
        if (!map) return;
        const ll = L.latLng(pos.coords.latitude, pos.coords.longitude);
        youRef.current?.remove();
        youRef.current = L.circleMarker(ll, {
          radius: 8,
          color: "#16121F",
          weight: 2,
          fillColor: "#2FE6E6",
          fillOpacity: 1,
        })
          .addTo(map)
          .bindTooltip("You are here — not saved", { direction: "top" });
        map.setView(ll, 14, { animate: true });
        setLocMsg(
          TRICITY_BOUNDS.contains(ll) ? "" : "You're outside the Tricity — the board stays put",
        );
        window.setTimeout(() => setLocMsg(""), 5000);
      },
      (err) => {
        setLocMsg(
          err.code === 1 ? "Location was not shared" : "Could not find you — try again",
        );
        window.setTimeout(() => setLocMsg(""), 5000);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const activeEvent = events.find((e) => e.id === activeId);
  const categories = Array.from(
    new Map(events.map((e) => [e.category, catOf(e.category)])).values(),
  );
  const liveCount = events.filter((e) => e.live).length;

  const selectedLandmark = landmarkId ? LANDMARKS.find((l) => l.id === landmarkId) ?? null : null;
  const landmarkMeta = selectedLandmark ? LANDMARK_META[selectedLandmark.kind] : null;
  const landmarkPlans = selectedLandmark
    ? events
        .map((e) => ({ e, d: distanceM(e.lat, e.lng, selectedLandmark.lat, selectedLandmark.lng) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
    : [];

  const categoryChips = categories.map((c) => (
    <span key={c.name} className="flex items-center gap-1.5 font-mono text-[10px] font-bold">
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full border border-ink"
        style={{ background: c.color }}
      />
      {c.name}
    </span>
  ));

  const chipRow = (
    <div className="flex max-w-[280px] flex-wrap gap-x-3 gap-y-1">{categoryChips}</div>
  );

  return (
    <div
      className={`relative h-full w-full ${className}`}
      onMouseLeave={() => setWheelZoom(false)}
    >
      <div
        ref={elRef}
        className={`h-full w-full ${interactive ? "" : "pointer-events-none"}`}
        aria-label="Live Tricity map"
      />

      {/* wide screens: a board header and a separate legend in the two left corners */}
      {interactive && (
        <div className="map-floating-panel absolute top-3 left-3 z-[500] hidden sm:block">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] border-2 border-ink bg-lime text-sm">
              📍
            </span>
            <div>
              <p className="font-display text-sm font-extrabold leading-tight">
                Explore the Tricity
              </p>
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-inksoft">
                Mohali · Chandigarh · Panchkula
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex gap-4">
            <div>
              <p className="font-display text-lg font-extrabold leading-none">{events.length}</p>
              <p className="label-mono mt-1 text-inksoft">Events</p>
            </div>
            <div>
              <p className="font-display text-lg font-extrabold leading-none text-hot">
                {liveCount}
              </p>
              <p className="label-mono mt-1 text-inksoft">Live now</p>
            </div>
          </div>
        </div>
      )}

      {interactive && categories.length > 0 && !selectedLandmark && (
        <div className="map-floating-panel absolute bottom-3 left-3 z-[500] hidden max-w-[calc(100%-24px)] sm:block">
          <p className="label-mono mb-1.5 text-inksoft">Categories</p>
          {chipRow}
        </div>
      )}

      {/* phones: one compact pill opens the same category list on demand */}
      {interactive && (
        <div className="absolute top-3 left-3 z-[500] flex flex-col items-start gap-2 sm:hidden">
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-expanded={infoOpen}
            aria-controls="map-info"
            className="map-floating-panel map-pill"
          >
            <span>
              📍 {events.length} events · <span className="text-hot">{liveCount} live</span>
            </span>
            <span aria-hidden>{infoOpen ? "✕" : "▾"}</span>
          </button>
          {infoOpen && categories.length > 0 && (
            <div
              id="map-info"
              className="map-floating-panel w-[min(230px,calc(100vw-24px))]"
            >
              <p className="label-mono mb-1.5 text-inksoft">Categories</p>
              {chipRow}
            </div>
          )}
        </div>
      )}

      {/* the tapped landmark, with what it is and how far it is from the plans */}
      {interactive && selectedLandmark && landmarkMeta && (
        <div className="map-floating-panel absolute bottom-3 left-3 z-[520] w-[min(262px,calc(100%-24px))]">
          <div className="flex items-start justify-between gap-2">
            <span
              className="sticker px-2 py-0.5 text-[9px] text-ink"
              style={{ background: landmarkMeta.color }}
            >
              {landmarkMeta.emoji} {landmarkMeta.label}
            </span>
            <button
              type="button"
              onClick={() => setLandmarkId(null)}
              aria-label="Close landmark"
              className="-mt-1 -mr-1 grid h-6 w-6 place-items-center rounded-lg border-2 border-ink bg-card text-[11px] font-bold"
            >
              ✕
            </button>
          </div>
          <p className="mt-1.5 font-display text-base font-extrabold leading-tight">
            {selectedLandmark.name}
          </p>
          <p className="font-mono text-[10px] text-inksoft">
            {selectedLandmark.area} · {selectedLandmark.city}
          </p>
          <p className="mt-1.5 text-xs leading-snug">{selectedLandmark.detail}</p>

          {landmarkPlans.length > 0 && (
            <>
              <p className="label-mono mt-2.5 text-inksoft">nearest plans</p>
              <ul className="mt-1 space-y-1">
                {landmarkPlans.map(({ e, d }) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="truncate">{e.emoji} {e.title}</span>
                    <span className="shrink-0 font-mono text-[10px] font-bold">{fmtDistance(d)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-2 font-mono text-[9px] text-inksoft">
            approximate locations · map © OpenStreetMap
          </p>
        </div>
      )}

      {/* the selected pin, with a way through to the event */}
      {interactive && activeEvent && onPick && (
        <div className="map-floating-panel absolute right-3 bottom-7 z-[500] w-[min(250px,calc(100%-24px))]">
          <div className="flex items-center justify-between gap-2">
            <p className="label-mono text-inksoft">Selected event</p>
            {activeEvent.live && (
              <span className="sticker bg-hot px-2 py-0.5 text-[9px] text-white">● live</span>
            )}
          </div>
          <p className="mt-1 line-clamp-2 font-display text-sm font-extrabold leading-snug">
            {activeEvent.emoji} {activeEvent.title}
          </p>
          <p className="font-mono text-[10px] text-inksoft">
            {activeEvent.category} · {activeEvent.city}
          </p>
          <button
            type="button"
            onClick={() => onPick(activeEvent.id)}
            className="btn mt-2 w-full bg-lime px-3 py-1.5 text-xs"
          >
            View event →
          </button>
        </div>
      )}

      {interactive && (
                  <div className="map-ctl absolute top-3 right-3 z-[500]">
          <button
            type="button"
            className={`map-ctl-btn ${showLandmarks ? "is-lime" : ""}`}
            title={
              !showLandmarks
                ? "Show nearby landmarks (restaurants, hospitals, parks, malls)"
                : zoom < LANDMARK_ZOOM
                  ? "Landmarks are on — zoom in to see them"
                  : "Hide nearby landmarks"
            }
            aria-label="Toggle nearby landmarks"
            aria-pressed={showLandmarks}
            onClick={() => {
              setShowLandmarks((v) => !v);
              setLandmarkId(null);
            }}
          >
            🏛
          </button>
          <button
            type="button"
            className={`map-ctl-btn ${wheelZoom ? "is-violet" : ""}`}
            title={
              wheelZoom
                ? "Scroll zoom is on — leave the map to lock the page again"
                : "Click to zoom with your scroll wheel"
            }
            aria-label="Toggle scroll wheel zoom"
            aria-pressed={wheelZoom}
            onClick={() => setWheelZoom((v) => !v)}
          >
            🖱
          </button>
          <button
            type="button"
            className="map-ctl-btn"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => mapRef.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            className="map-ctl-btn"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => mapRef.current?.zoomOut()}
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