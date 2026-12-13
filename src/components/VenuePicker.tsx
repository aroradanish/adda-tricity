import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  G_KEY,
  googleMapsBroken,
  loadGoogleMaps,
  markGoogleBroken,
  subscribeGoogleBroken,
  TRICITY,
  USING_GOOGLE,
} from "./GoogleEventMap";

/* Google Maps draws the picker when VITE_GOOGLE_MAPS_KEY is set (free for the
   first 10,000 map loads a month). Without a key the picker falls back to
   OpenStreetMap tiles, so the form never breaks. */
/* OpenStreetMap tiles need no key; CARTO now wants one, so it is not used. */
const TILES = () => "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const isDark = () => document.documentElement.classList.contains("dark");
const TILE_FILTER = "invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9)";
const ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface Props {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  height?: number;
}

/** Click (or drag the pin) to put the venue exactly where it is. */
export function VenuePicker(props: Props) {
  /* a refused Google key hands the picker to the OpenStreetMap tiles */
  const broken = useSyncExternalStore(subscribeGoogleBroken, googleMapsBroken, () => false);
  if (USING_GOOGLE && !broken) return <GoogleVenuePicker {...props} />;
  return <LeafletVenuePicker {...props} />;
}

/* the box, the locate button and the message are the same for both maps */
function Frame({
  height,
  locate,
  msg,
  children,
}: {
  height: number;
  locate: () => void;
  msg: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{ height }}
      className="relative z-0 overflow-hidden rounded-2xl border-[2.5px] border-ink"
    >
      {children}

      <button
        type="button"
        onClick={locate}
        title="Ask the browser for your position and move the pin there"
        className="absolute right-2 bottom-2 z-[800] rounded-full border-2 border-ink bg-card px-3 py-1 font-mono text-[10px] font-bold"
        style={{ boxShadow: "2px 2px 0 var(--hard)" }}
      >
        📍 use my location
      </button>

      {msg && (
        <p className="absolute top-2 left-2 z-[800] max-w-[calc(100%-1rem)] rounded-xl border-2 border-ink bg-sun px-2 py-1 font-mono text-[10px] font-bold text-ink">
          {msg}
        </p>
      )}
    </div>
  );
}

/* permission is asked only on tap; the spot is used here and nowhere else */
function useLocate(onFix: (lat: number, lng: number) => void) {
  const [msg, setMsg] = useState("");
  const fixRef = useRef(onFix);
  fixRef.current = onFix;
  const locate = () => {
    if (!navigator.geolocation) {
      setMsg("This browser cannot share a location");
      return;
    }
    setMsg("finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        fixRef.current(nextLat, nextLng);
        setMsg("Pin moved to you — drag it to the exact spot");
        window.setTimeout(() => setMsg(""), 5000);
      },
      (err) => {
        setMsg(err.code === 1 ? "Location was not shared" : "Could not find you — try again");
        window.setTimeout(() => setMsg(""), 5000);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  };
  return { msg, locate };
}

function GoogleVenuePicker({ lat, lng, onChange, height = 260 }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [failed, setFailed] = useState(false);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const latRef = useRef(lat);
  const lngRef = useRef(lng);
  latRef.current = lat;
  lngRef.current = lng;

  const moveTo = (nextLat: number, nextLng: number) => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    marker.position = { lat: nextLat, lng: nextLng };
    map.setView({ lat: nextLat, lng: nextLng }, Math.max(map.getZoom(), 15));
    changeRef.current(nextLat, nextLng);
  };

  const { msg, locate } = useLocate(moveTo);

  useEffect(() => {
    let dead = false;
    const el = elRef.current;
    if (!el) return;

    loadGoogleMaps(G_KEY)
      .then((g) => {
        if (dead) return;
        /* a fresh child node each mount — Google refuses to start twice on one */
        const host = document.createElement("div");
        host.style.cssText = "width:100%;height:100%";
        el.appendChild(host);
        const map = new g.maps.Map(host, {
          mapId: "DEMO_MAP_ID",
          center: { lat: latRef.current, lng: lngRef.current },
          zoom: 14,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: "cooperative",
          restriction: { latLngBounds: TRICITY, strictBounds: false },
        });
        mapRef.current = map;

        /* the pin you can drag, with the same look as the board pins */
        const pin = document.createElement("span");
        pin.className = "pin is-active";
        pin.textContent = "📍";
        const marker = new g.maps.marker.AdvancedMarkerElement({
          map,
          position: { lat: latRef.current, lng: lngRef.current },
          content: pin,
          title: "Drag me to the exact venue",
          gmpDraggable: true,
        });
        markerRef.current = marker;

        marker.addListener("dragend", () => {
          const at = marker.position;
          if (!at) return;
          changeRef.current(Number(at.lat.toFixed(6)), Number(at.lng.toFixed(6)));
        });
        map.addListener("click", (e: any) => {
          if (!e.latLng) return;
          const nextLat = Number(e.latLng.lat().toFixed(6));
          const nextLng = Number(e.latLng.lng().toFixed(6));
          marker.position = { lat: nextLat, lng: nextLng };
          changeRef.current(nextLat, nextLng);
        });
      })
      .catch(() => {
        markGoogleBroken();
        if (!dead) setFailed(true);
      });

    return () => {
      dead = true;
      markerRef.current = null;
      mapRef.current = null;
      if (el) el.replaceChildren();
    };
  }, []);

  /* keep the pin in sync when a city preset moves it */
  useEffect(() => {
    const marker = markerRef.current;
    const map = mapRef.current;
    if (!marker || !map) return;
    const at = marker.position;
    if (at && Math.abs(at.lat - lat) < 1e-6 && Math.abs(at.lng - lng) < 1e-6) return;
    marker.position = { lat, lng };
    map.setView({ lat, lng }, Math.max(map.getZoom(), 13));
  }, [lat, lng]);

  if (failed) {
    return (
      <div
        style={{ height }}
        className="grid place-items-center rounded-2xl border-[2.5px] border-ink bg-paper2 p-4"
      >
        <p className="max-w-[300px] text-center text-xs text-inksoft">
          The Google map did not load. Check the key and that it is allowed on this web address.
        </p>
      </div>
    );
  }

  return (
    <Frame height={height} locate={locate} msg={msg}>
      <div
        ref={elRef}
        className="h-full w-full"
        aria-label="Venue location picker map"
      />
    </Frame>
  );
}

function LeafletVenuePicker({ lat, lng, onChange, height = 260 }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  const moveTo = (nextLat: number, nextLng: number) => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    marker.setLatLng([nextLat, nextLng]);
    map.setView([nextLat, nextLng], Math.max(map.getZoom(), 15), { animate: true });
    changeRef.current(nextLat, nextLng);
  };

  const { msg, locate } = useLocate(moveTo);

  useEffect(() => {
    const el = elRef.current;
    if (!el || mapRef.current) return;
    /* zooming out to 9 keeps the whole Tricity (and Kasauli/Morni) reachable */
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, minZoom: 9 }).setView(
      [lat, lng],
      14,
    );
    map.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(TILES(), {
      maxZoom: 19,
      attribution: ATTR,
    }).addTo(map);
    const swap = () => {
      const pane = tiles.getContainer();
      if (pane) pane.style.filter = isDark() ? TILE_FILTER : "";
    };
    swap();
    const themeWatch = new MutationObserver(swap);
    themeWatch.observe(document.documentElement, { attributeFilter: ["class"] });

    const marker = L.marker([lat, lng], {
      draggable: true,
      icon: L.divIcon({
        className: "",
        html: '<span class="pin is-active">📍</span>',
        iconSize: [42, 42],
        iconAnchor: [21, 21],
      }),
    }).addTo(map);
    marker.bindTooltip("Drag me to the exact venue", { direction: "top", offset: [0, -12] });

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      changeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });
    map.on("click", (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      changeRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });

    mapRef.current = map;
    markerRef.current = marker;
    return () => {
      themeWatch.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* keep the pin in sync when a city preset moves it */
  useEffect(() => {
    const marker = markerRef.current;
    const map = mapRef.current;
    if (!marker || !map) return;
    const current = marker.getLatLng();
    if (Math.abs(current.lat - lat) < 1e-6 && Math.abs(current.lng - lng) < 1e-6) return;
    marker.setLatLng([lat, lng]);
    map.setView([lat, lng], Math.max(map.getZoom(), 13));
  }, [lat, lng]);

  return (
    <Frame height={height} locate={locate} msg={msg}>
      <div ref={elRef} className="h-full w-full" aria-label="Venue location picker map" />
    </Frame>
  );
}
