import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EventCard } from "../components/EventCard";
import { Reveal } from "../components/ui";
import { CATEGORIES, CITIES, type Category, type City } from "../data";
import { citySlug } from "../seoMeta";
import { useApp } from "../store";

/* promoted plans float up, everything else stays in date order */
const promoted = (e: { promotion?: { tier: string } | null }) => (e.promotion ? 0 : 1);

export default function Explore() {
  const { events } = useApp();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [city, setCity] = useState<City | "All">("All");
  const [cat, setCat] = useState<Category | "All">("All");
  const [freeOnly, setFreeOnly] = useState(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return events
      .filter((e) => {
        if (city !== "All" && e.city !== city) return false;
        if (cat !== "All" && e.category !== cat) return false;
        if (freeOnly && e.price > 0) return false;
        if (!needle) return true;
        const hay = `${e.title} ${e.area} ${e.city} ${e.blurb} ${e.vibes.join(" ")} ${e.host.name} ${e.category}`.toLowerCase();
        return hay.includes(needle);
      })
      .sort(
        (a, b) =>
          promoted(a) - promoted(b) ||
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      );
  }, [events, q, city, cat, freeOnly]);

  const promo = list.filter((e) => e.promotion);
  const rest = list.filter((e) => !e.promotion);
  const hasFilters = city !== "All" || cat !== "All" || q.trim() !== "" || freeOnly;

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-8 pb-4 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="sticker -rotate-2 bg-cyan">🧭 explore · tricity</span>
          <h1 className="mt-3 font-display text-4xl leading-none font-extrabold sm:text-5xl">
            Find your next <span className="text-violet">plan</span>
          </h1>
          <p className="mt-2 max-w-xl text-inksoft">
            Everything on the board in one scrollable grid. Search by name, area, host or vibe, then
            narrow it down by city and category — or jump to the map if you'd rather pick a pin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="sticker bg-lime">🪧 {list.length} plans</span>
          <Link to="/map" className="sticker bg-card hover:bg-paper2">
            📡 open the map →
          </Link>
        </div>
      </div>

      {/* filters */}
      <div className="mb-7 flex flex-col gap-4">
        <div className="flex flex-col gap-3 rounded-[22px] border-2 border-ink bg-card p-3 shadow-[4px_4px_0_0_var(--hard)] sm:flex-row sm:items-center">
          <input
            className="input flex-1 border-0 shadow-none focus:shadow-none"
            placeholder="🔎 Search events by name, area, host or vibe…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search events"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFreeOnly((f) => !f)}
              className={`btn px-3 py-1.5 text-xs ${freeOnly ? "bg-lime text-ink" : "bg-paper"}`}
              title="Only show free plans"
            >
              ₹0 free only
            </button>
            {hasFilters && (
              <button
                className="btn bg-card px-3 py-1.5 text-xs"
                onClick={() => {
                  setQ("");
                  setCity("All");
                  setCat("All");
                  setFreeOnly(false);
                }}
              >
                ✕ reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["All", ...CITIES] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCity(c)}
              className={`btn px-4 py-2 text-sm ${city === c ? "bg-slab text-lime" : "bg-card"}`}
            >
              {c === "All" ? "🌎 All Tricity" : c}
            </button>
          ))}
        </div>

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <button
            onClick={() => setCat("All")}
            className={`btn shrink-0 px-4 py-2 text-sm ${cat === "All" ? "bg-violet text-white" : "bg-card"}`}
          >
            All vibes
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.name}
              onClick={() => setCat(c.name)}
              className={`btn shrink-0 px-4 py-2 text-sm ${cat === c.name ? "on-bright" : "bg-card"}`}
              style={cat === c.name ? { background: c.color } : undefined}
            >
              {c.emoji} {c.name}
            </button>
          ))}
        </div>
      </div>

      {promo.length > 0 && (
        <section className="mb-9">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="sticker bg-hot text-ink">🔥 promoted</span>
            <span className="label-mono text-inksoft">paid placement · clearly labelled</span>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {promo.map((e, i) => (
              <Reveal key={e.id} delay={Math.min(i, 4) * 0.04}>
                <EventCard event={e} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {list.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((e, i) => (
            <Reveal key={e.id} delay={Math.min(i, 6) * 0.04}>
              <EventCard event={e} />
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="rounded-[22px] border-[2.5px] border-dashed border-ink bg-card p-10 text-center">
          <p className="font-display text-2xl font-extrabold">No plans match 🙈</p>
          <p className="mx-auto mt-2 max-w-md text-inksoft">
            Nothing on the board fits that search yet. Widen the filters, or post the first one.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              className="btn bg-lime"
              onClick={() => {
                setQ("");
                setCity("All");
                setCat("All");
                setFreeOnly(false);
              }}
            >
              Reset filters
            </button>
            <Link to="/create" className="btn bg-card">
              ＋ Create an event
            </Link>
          </div>
        </div>
      )}

      <p className="mt-8 font-mono text-[11px] text-inksoft">
        Want to browse by place instead?{" "}
        {CITIES.map((c, i) => (
          <span key={c}>
            {i > 0 && " · "}
            <Link to={`/events-in/${citySlug(c)}`} className="underline hover:text-violet">
              events in {c}
            </Link>
          </span>
        ))}
        {" · "}
        <Link to="/map" className="underline hover:text-violet">
          the Tricity map
        </Link>
      </p>
    </div>
  );
}
