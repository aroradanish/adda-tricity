import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EventMap } from "../components/EventMap";
import { Tilt } from "../components/ui";
import { CATEGORIES, CITIES, catOf, fmtDate, priceLabel, type City } from "../data";
import { categorySlug, citySlug } from "../seoMeta";
import { useApp } from "../store";

export default function MapView() {
  const { events, stats } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [city, setCity] = useState<City | "All">("All");
  const [cat, setCat] = useState<string>("All");
  const [active, setActive] = useState<string | null>(null);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return events
      .filter(
        (e) =>
          (city === "All" || e.city === city) &&
          (cat === "All" || e.category === cat) &&
          (!needle ||
            e.title.toLowerCase().includes(needle) ||
            e.area.toLowerCase().includes(needle) ||
            e.vibes.join(" ").toLowerCase().includes(needle)),
      )
      .sort((a, b) => (a.promotion ? 0 : 1) - (b.promotion ? 0 : 1));
  }, [events, q, city, cat]);



  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-8 pb-4 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="sticker -rotate-2 bg-cyan">📡 event map · tricity</span>
          <h1 className="mt-3 font-display text-4xl leading-none font-extrabold sm:text-5xl">
            Every plan on <span className="text-violet">one map</span>
          </h1>
          <p className="mt-2 max-w-lg text-inksoft">
            Pins are placed by organisers at their venue. Click one to open the event, or use the
            list to search and filter.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="sticker bg-lime">📍 {stats.events} event pins</span>
          <span className="sticker bg-card">👥 {stats.joins} registrations</span>
          <span className="sticker bg-sun">📍 tap a pin to open it</span>
          <Link to="/explore" className="sticker bg-card hover:bg-paper2">
            🧭 browse as cards →
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[370px_1fr]">
        {/* ---- side list ---- */}
        <aside className="flex flex-col rounded-[22px] border-[2.5px] border-ink bg-card p-3 shadow-[5px_5px_0_0_var(--hard)] lg:sticky lg:top-20 lg:h-[calc(100vh-13rem)]">
          <input
            className="input"
            placeholder="🔎 Search events, areas, vibes…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />

          {/* four cities fit as a grid — no chip row sliced by the panel's rounded edge */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(["All", ...CITIES] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCity(c)}
                className={`btn w-full justify-center px-2 py-1.5 text-xs ${city === c ? "bg-slab text-lime" : "bg-paper"}`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* vibes scroll under a fade, so the row ends softly instead of being cut */}
          <div className="mt-2 [mask-image:linear-gradient(to_right,#000_90%,transparent)]">
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              <button
                onClick={() => setCat("All")}
                className={`btn shrink-0 px-3 py-1.5 text-xs ${cat === "All" ? "bg-violet text-white" : "bg-paper"}`}
              >
                All vibes
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setCat(c.name)}
                  className={`btn shrink-0 px-3 py-1.5 text-xs ${cat === c.name ? "text-ink" : "bg-paper"}`}
                  style={cat === c.name ? { background: c.color } : undefined}
                >
                  {c.emoji}
                </button>
              ))}
            </div>
          </div>

          <p className="label-mono mt-3 mb-2 text-inksoft">
            {list.length} {list.length === 1 ? "pin" : "pins"} on this map
          </p>

          <div className="thin-scroll -mr-1 flex flex-col gap-2 overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {list.map((e) => (
                <motion.button
                  key={e.id}
                  layout
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  onClick={() => nav(`/events/${e.id}`)}
                  onMouseEnter={() => setActive(e.id)}
                  onMouseLeave={() => setActive(null)}
                  className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition ${
                    active === e.id
                      ? "border-violet bg-paper2 shadow-[3px_3px_0_0_#6C2BFF]"
                      : "border-ink bg-paper hover:bg-paper2"
                  }`}
                >
                  <span
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-ink text-xl"
                    style={{ background: catOf(e.category).color }}
                  >
                    {e.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold">{e.title}</span>
                      {e.live && <span className="anim-blink text-xs">🔴</span>}
                    </span>
                    <span className="label-mono block truncate text-inksoft">
                      {fmtDate(e.startsAt)} · {e.area}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-inksoft">
                        {priceLabel(e.price)} · {e.attendees}/{e.capacity} going
                      </span>
                    </span>
                  </span>
                </motion.button>
              ))}
            </AnimatePresence>

            {list.length === 0 && (
              <div className="rounded-2xl border-2 border-dashed border-ink p-6 text-center">
                <p className="font-display font-extrabold">No pins match 🙈</p>
                <button
                  className="btn mt-3 bg-lime text-xs"
                  onClick={() => {
                    setQ("");
                    setCity("All");
                    setCat("All");
                  }}
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* ---- map ---- */}
        <div className="relative h-[52vh] overflow-hidden rounded-[22px] border-[3px] border-ink bg-paper2 shadow-[7px_7px_0_0_var(--hard)] lg:h-[calc(100vh-13rem)]">
          <AnimatePresence>
            <motion.div
              key="map"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0"
            >
              <EventMap
                events={list}
                activeId={active}
                onPick={(id) => nav(`/events/${id}`)}
                panToActive
              />
            </motion.div>
          </AnimatePresence>


          <div className="pointer-events-none absolute right-3 bottom-6 z-[500] flex flex-col items-end gap-1">
            {CATEGORIES.slice(0, 4).map((c) => (
              <span key={c.name} className="sticker bg-card/95 text-[10px]">
                <span
                  className="grid h-4 w-4 place-items-center rounded-full border border-ink text-[9px]"
                  style={{ background: c.color }}
                />
                {c.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* legend / tips */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          { i: "🔴", t: "Live plan", d: "Happening right now, pulsing red ring.", c: "#CBFF3D" },
          { i: "📍", t: "Map pins + landmarks", d: "Zoom in past 14 for restaurants, parks and hospitals near a plan.", c: "#FF4FD8" },
          { i: "🧭", t: "Your own spot", d: "Tap the 📍 control to see where you are. Nothing is saved.", c: "#2FE6E6" },
        ].map((l) => (
          <Tilt key={l.t}>
            <div className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-card px-4 py-3">
              <span
                className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink"
                style={{ background: l.c }}
              >
                {l.i}
              </span>
              <div>
                <p className="text-sm font-bold">{l.t}</p>
                <p className="text-xs text-inksoft">{l.d}</p>
              </div>
            </div>
          </Tilt>
        ))}
      </div>

      {/* crawlable way into the city + category landing pages */}
      <section className="mt-8" aria-labelledby="browse-cities">
        <h2 id="browse-cities" className="font-display text-2xl font-extrabold">
          Browse the board by city
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {CITIES.map((c) => (
            <div key={c} className="rounded-2xl border-2 border-ink bg-card px-4 py-3">
              <Link
                to={`/events-in/${citySlug(c)}`}
                className="font-display text-lg font-extrabold hover:text-violet"
              >
                Events in {c} →
              </Link>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {CATEGORIES.map((cat) => (
                  <Link
                    key={cat.name}
                    to={`/events-in/${citySlug(c)}/${categorySlug(cat.name)}`}
                    className="font-mono text-[10px] text-inksoft underline decoration-dotted hover:text-violet"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}