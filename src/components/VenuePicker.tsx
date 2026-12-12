import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";

const MT_KEY = ((import.meta.env.VITE_MAPTILER_KEY as string | undefined) ?? "").trim();
const TILES = (dark: boolean) =>
  MT_KEY
    ? `https://api.maptiler.com/maps/basic-v2${dark ? "-dark" : ""}/256/{z}/{x}/{y}.png?key=${MT_KEY}`
    : `https://{s}.basemaps.cartocdn.com/${dark ? "dark_all" : "light_all"}/{z}/{x}/{y}{r}.png`;
const isDark = () => document.documentElement.classList.contains("dark");
const ATTR = MT_KEY
  ? '© <a href="https://maptiler.com/copyright/">MapTiler</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  : "&copy; OpenStreetMap &copy; CARTO";

interface Props {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  height?: number;
}

/** Click (or drag the pin) to put the venue exactly where it is. */
export function VenuePicker({ lat, lng, onChange, height = 260 }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const [msg, setMsg] = useState("");

  /* Asks the browser only when tapped, then moves the pin. The position is
     used here and calls onChange — it is not stored anywhere else. */
  const locate = () => {
    if (!navigator.geolocation) {
      setMsg("This browser cannot share a location");
      return;
    }
    setMsg("finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const map = mapRef.current;
        const marker = markerRef.current;
        if (!map || !marker) return;
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        marker.setLatLng([nextLat, nextLng]);
        map.setView([nextLat, nextLng], Math.max(map.getZoom(), 15), { animate: true });
        changeRef.current(nextLat, nextLng);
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

  useEffect(() => {
    const el = elRef.current;
    if (!el || mapRef.current) return;
    /* zooming out to 9 keeps the whole Tricity (and Kasauli/Morni) reachable */
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, minZoom: 9 }).setView([lat, lng], 14);
    map.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(TILES(isDark()), {
      subdomains: MT_KEY ? "abc" : "abcd",
      maxZoom: 18,
      attribution: ATTR,
    }).addTo(map);
    const swap = () => tiles.setUrl(TILES(isDark()));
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
    <div
      style={{ height }}
      className="relative z-0 overflow-hidden rounded-2xl border-[2.5px] border-ink"
    >
      <div ref={elRef} className="h-full w-full" aria-label="Venue location picker map" />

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
