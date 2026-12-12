import { useEffect, useId, useState, type KeyboardEvent } from "react";
import type { City } from "../data";
import { searchPlaces, type PlaceResult } from "../locationSearch";

interface Props {
  city?: City;
  onPick: (place: PlaceResult) => void;
}

/** Type a venue name or street address, pick it, and the pin moves there. */
export function VenueSearch({ city, onPick }: Props) {
  const id = useId();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<PlaceResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [active, setActive] = useState(-1);
  const [picked, setPicked] = useState<PlaceResult | null>(null);

  useEffect(() => {
    const term = q.trim();
    setActive(-1);
    if (term.length < 3) {
      setRows([]);
      setBusy(false);
      setErr("");
      return;
    }
    const ctrl = new AbortController();
    setBusy(true);
    /* debounce so a typed address is one or two lookups, not one per key */
    const timer = window.setTimeout(() => {
      searchPlaces(term, { city, signal: ctrl.signal })
        .then((found) => {
          setRows(found);
          setErr("");
        })
        .catch((e: unknown) => {
          if ((e as Error)?.name === "AbortError") return;
          setRows([]);
          setErr("address search is unreachable — drag the pin by hand instead");
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setBusy(false);
        });
    }, 350);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [q, city]);

  const choose = (place: PlaceResult) => {
    onPick(place);
    setPicked(place);
    setQ("");
    setRows([]);
    setActive(-1);
    setErr("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(rows.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && active >= 0 && rows[active]) {
      e.preventDefault();
      choose(rows[active]);
    } else if (e.key === "Escape") {
      setRows([]);
      setActive(-1);
    }
  };

  const showList = q.trim().length >= 3;

  return (
    <div>
      <label className="label-mono block pb-1.5" htmlFor={`${id}-q`}>
        find your exact location
      </label>
      <p className="mb-2 text-xs text-inksoft">
        Type a venue, landmark, park, market or full address — “Elante Mall”, “Sukhna Lake”,
        “Terraced Garden”, “412 Sector 15”. Pick a result and the pin jumps to it.
      </p>
      <input
        id={`${id}-q`}
        className="input"
        placeholder="🔎 search a place or address in the Tricity"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPicked(null);
        }}
        onKeyDown={onKeyDown}
        autoComplete="off"
        maxLength={90}
        role="combobox"
        aria-expanded={showList && rows.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
      />

      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="address search results"
          className="mt-1.5 overflow-hidden rounded-xl border-2 border-ink bg-card shadow-[3px_3px_0_0_var(--hard)]"
        >
          {busy && <li className="px-3 py-2 font-mono text-[11px] text-inksoft">searching the Tricity…</li>}
          {!busy && err && <li className="px-3 py-2 font-mono text-[11px] text-hot">{err}</li>}
          {!busy && !err && rows.length === 0 && (
            <li className="px-3 py-2 font-mono text-[11px] text-inksoft">
              nothing matched — try the landmark name, a nearby street, or drag the pin
            </li>
          )}
          {!busy &&
            rows.map((r, i) => (
              <li key={r.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onClick={() => choose(r)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-start gap-2 border-b-2 border-ink/10 px-3 py-2 text-left last:border-0 ${
                    i === active ? "bg-paper2" : "bg-card"
                  }`}
                >
                  <span aria-hidden>📍</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{r.name}</span>
                    {r.detail && (
                      <span className="block truncate font-mono text-[10px] text-inksoft">{r.detail}</span>
                    )}
                    {r.km >= 1 && (
                      <span className="block font-mono text-[10px] text-inksoft">{r.km} km away</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
        </ul>
      )}

      {picked && (
        <p className="mt-2 rounded-xl border-2 border-dashed border-ink/40 bg-paper2 px-2.5 py-2 font-mono text-[11px]">
          📌 pin moved to <b>{picked.name}</b>
          {picked.detail ? ` · ${picked.detail}` : ""} · {picked.lat.toFixed(5)}, {picked.lng.toFixed(5)}
        </p>
      )}

      <p className="mt-1.5 font-mono text-[10px] text-inksoft">
        address search © OpenStreetMap contributors
      </p>
    </div>
  );
}
