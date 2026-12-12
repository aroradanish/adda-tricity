import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Marquee, Reveal, SectionHead, Tilt } from "../components/ui";
import { CITIES, FOOD_KINDS, FOOD_PLACES, type City, type FoodKind } from "../data";

const TICKER = [
  "🍕 late-night thali in Sector 17 till 2 AM",
  "☕ filter coffee + a plug at every table, Phase 5",
  "🥞 pancakes till 4 in Sector 5, Panchkula",
  "🥟 ₹10 golgappa plate, 21 waters, Industrial Area",
  "🍰 freakshakes at Elante after the movie",
  "🏔️ midnight maggi on the Morni road",
  "🍨 rabri falooda season is officially on",
  "🌿 pure-veg tandoor buffet, Phase 6",
];

export default function EatOut() {
  const [city, setCity] = useState<City | "All Tricity">("All Tricity");
  const [kind, setKind] = useState<FoodKind | "All">("All");
  const [q, setQ] = useState("");
  const [budget, setBudget] = useState<"Any budget" | "Under ₹400" | "₹400–800" | "₹800+">(
    "Any budget",
  );

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = FOOD_PLACES.filter((p) => {
      if (city !== "All Tricity" && p.city !== city) return false;
      if (kind !== "All" && p.kind !== kind) return false;
      if (budget === "Under ₹400" && p.costForTwo >= 400) return false;
      if (budget === "₹400–800" && (p.costForTwo < 400 || p.costForTwo > 800)) return false;
      if (budget === "₹800+" && p.costForTwo < 800) return false;
      if (!needle) return true;
      const hay = `${p.name} ${p.area} ${p.city} ${p.blurb} ${p.tags.join(" ")} ${p.kind}`.toLowerCase();
      return hay.includes(needle);
    });
    // paid placements float to the top — that's what the partner plan buys
    return filtered.sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || b.score - a.score);
  }, [city, kind, q, budget]);

  const hasFilters =
    city !== "All Tricity" || kind !== "All" || q.trim() !== "" || budget !== "Any budget";

  const featuredCount = FOOD_PLACES.filter((p) => p.featured).length;

  return (
    <div>
      {/* ============ HERO ============ */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 dotgrid opacity-50" />
        <div className="anim-gradient pointer-events-none absolute -top-24 -left-24 h-[380px] w-[380px] rounded-full bg-tang/35 blur-3xl" />
        <div
          className="anim-gradient pointer-events-none absolute -top-16 right-0 h-[340px] w-[340px] rounded-full bg-pink/30 blur-3xl"
          style={{ animationDelay: "2s" }}
        />

        <div className="relative mx-auto max-w-[1280px] px-4 pt-12 pb-8 sm:px-6">
          <motion.span
            initial={{ opacity: 0, y: -10, rotate: -6 }}
            animate={{ opacity: 1, y: 0, rotate: -2 }}
            transition={{ duration: 0.5 }}
            className="sticker bg-tang"
          >
            🍕 eat-out · featured food places
          </motion.span>

          <h1 className="mt-5 font-display text-[13vw] leading-[0.85] font-extrabold sm:text-6xl lg:text-[4.6rem]">
            <motion.span
              className="mr-3 inline-block text-ink"
              initial={{ opacity: 0, y: 50, rotate: -6 }}
              animate={{ opacity: 1, y: 0, rotate: -2 }}
              transition={{ type: "spring", stiffness: 140, damping: 12 }}
            >
              WHERE THE
            </motion.span>
            <motion.span
              className="mr-3 inline-block text-tang"
              style={{ textShadow: "4px 4px 0 rgba(22,18,31,.12)" }}
              initial={{ opacity: 0, y: 50, rotate: 4 }}
              animate={{ opacity: 1, y: 0, rotate: 2 }}
              transition={{ delay: 0.1, type: "spring", stiffness: 140, damping: 12 }}
            >
              TRICITY
            </motion.span>
            <motion.span
              className="inline-block text-hot"
              style={{ textShadow: "4px 4px 0 rgba(22,18,31,.12)" }}
              initial={{ opacity: 0, y: 50, rotate: -4 }}
              animate={{ opacity: 1, y: 0, rotate: -2 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 140, damping: 12 }}
            >
              EATS.
            </motion.span>
          </h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="mt-4 max-w-2xl text-lg leading-snug text-inksoft"
          >
            Cafés, late-night thalis, dessert counters and street lanes across Mohali, Chandigarh
            & Panchkula — with the{" "}
            <span className="font-bold text-ink">paid spots clearly labelled</span>, exactly like
            boosted plans.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="mt-7 flex flex-wrap items-center gap-3"
          >
            <a href="#spots" className="btn btn-lg bg-lime">
              Find a table ↓
            </a>
            <Link to="/create" className="btn btn-lg bg-card">
              Turn it into a plan
            </Link>
          </motion.div>

          <div className="mt-8 flex flex-wrap gap-3">
            {[
              { v: FOOD_PLACES.length, l: "spots", c: "#CBFF3D" },
              { v: 3, l: "cities", c: "#FF4FD8" },
              { v: featuredCount, l: "featured partners", c: "#FFC53D" },
              { v: FOOD_KINDS.length, l: "kinds of hungry", c: "#2FE6E6" },
            ].map((s) => (
              <span
                key={s.l}
                className="sticker on-bright"
                style={{ background: s.c, boxShadow: `3px 3px 0 var(--hard)` }}
              >
                <b className="font-display text-lg">{s.v}</b> {s.l}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ============ TICKER ============ */}
      <div className="border-y-[2.5px] border-ink bg-slab py-3 text-lime">
        <Marquee>
          {TICKER.map((t) => (
            <span key={t} className="font-mono text-sm tracking-wide whitespace-nowrap">
              {t}
            </span>
          ))}
        </Marquee>
      </div>

      {/* ============ SPOTS ============ */}
      <section id="spots" className="mx-auto max-w-[1280px] px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead
            kicker="the food board"
            title={
              <>
                Pick a <span className="text-hot">plate</span>
              </>
            }
            sub="Community-scored, budget-checked, and sponsored spots wear the badge."
          />
          <div className="mb-8 flex items-center gap-2">
            <span className="sticker bg-tang">{list.length} spots</span>
            <span className="sticker bg-card">sorted by featured first</span>
          </div>
        </div>

        {/* filters */}
        <div className="mb-7 flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-[22px] border-2 border-ink bg-card p-3 shadow-[4px_4px_0_0_var(--hard)] sm:flex-row sm:items-center">
            <input
              className="input flex-1 border-0 shadow-none focus:shadow-none"
              placeholder="🔎 search dishes, areas, tags…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search food places"
            />
            <div className="flex flex-wrap items-center gap-2">
              {(["Any budget", "Under ₹400", "₹400–800", "₹800+"] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => setBudget(b)}
                  className={`btn px-3 py-1.5 text-xs ${budget === b ? "bg-tang text-ink" : "bg-paper"}`}
                >
                  {b}
                </button>
              ))}
              {hasFilters && (
                <button
                  className="btn bg-card px-3 py-1.5 text-xs"
                  onClick={() => {
                    setQ("");
                    setCity("All Tricity");
                    setKind("All");
                    setBudget("Any budget");
                  }}
                >
                  ✕ reset
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["All Tricity", ...CITIES] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCity(c)}
                className={`btn px-4 py-2 text-sm ${city === c ? "bg-slab text-lime" : "bg-card"}`}
              >
                {c === "All Tricity" ? "🌎 " : ""}
                {c}
              </button>
            ))}
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <button
              onClick={() => setKind("All")}
              className={`btn shrink-0 px-4 py-2 text-sm ${kind === "All" ? "bg-violet text-white" : "bg-card"}`}
            >
              Everything
            </button>
            {FOOD_KINDS.map((k) => (
              <button
                key={k.name}
                onClick={() => setKind(k.name)}
                className={`btn shrink-0 px-4 py-2 text-sm ${kind === k.name ? "bg-slab text-lime" : "bg-card"}`}
              >
                {k.emoji} {k.name}
              </button>
            ))}
          </div>
        </div>

        {/* grid */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {list.map((p, i) => (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, y: 24, rotate: -1 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.3) }}
                className="h-full"
              >
                <Tilt className="h-full">
                  <article
                    className="relative flex h-full flex-col overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card shadow-[5px_5px_0_0_var(--hard)]"
                    style={p.featured ? { boxShadow: "6px 6px 0 0 #FFC53D" } : undefined}
                  >
                    {p.featured && (
                      <span className="label-mono absolute top-3 right-3 z-10 -rotate-2 rounded-full border-2 border-ink bg-sun px-2 py-1 font-bold">
                        ⭐ sponsored
                      </span>
                    )}

                    <div
                      className="flex items-center gap-3 border-b-2 border-ink px-4 py-3.5"
                      style={{ backgroundImage: `linear-gradient(135deg, ${p.gradient[0]}, ${p.gradient[1]})` }}
                    >
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border-2 border-ink bg-card text-2xl">
                        {p.emoji}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-lg leading-tight font-extrabold text-ink drop-shadow-[1px_1px_0_rgba(255,255,255,.5)]">
                          {p.name}
                        </h3>
                        <p className="truncate font-mono text-[11px] font-bold text-ink/80">
                          {p.area} · {p.city}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center gap-2">
                        <span className="sticker on-bright !px-2 !py-0.5 text-xs" style={{ background: "#CBFF3D" }}>
                          ★ {p.score.toFixed(1)}
                        </span>
                        <span className="sticker !px-2 !py-0.5 text-xs bg-card">₹{p.costForTwo} for two</span>
                        <span className="sticker !px-2 !py-0.5 text-xs bg-paper2">till {p.openTill}</span>
                      </div>

                      <p className="mt-3 text-sm leading-snug text-inksoft">{p.blurb}</p>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {p.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full border-2 border-ink/25 bg-paper2 px-2.5 py-0.5 font-mono text-[10px] text-inksoft"
                          >
                            {t}
                          </span>
                        ))}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                        <span className="label-mono text-inksoft">{p.kind}</span>
                        <Link to="/create" className="btn bg-lime px-3 py-1.5 text-xs">
                          plan around it →
                        </Link>
                      </div>
                    </div>
                  </article>
                </Tilt>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {list.length === 0 && (
          <div className="rounded-[22px] border-2 border-dashed border-ink bg-card p-10 text-center">
            <p className="font-display text-2xl font-extrabold">Nothing matches that combo 🙃</p>
            <p className="mt-2 text-inksoft">Widen the city or the kind of hungry you are.</p>
            <button
              className="btn mt-4 bg-lime"
              onClick={() => {
                setCity("All Tricity");
                setKind("All");
                setQ("");
                setBudget("Any budget");
              }}
            >
              Reset filters
            </button>
          </div>
        )}
      </section>

      {/* ============ PARTNER CTA ============ */}
      <section className="mx-auto mt-14 max-w-[1280px] px-4 sm:px-6">
        <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
          <Reveal>
            <div className="relative h-full overflow-hidden rounded-[24px] border-[3px] border-ink bg-slab p-6 text-chalk shadow-[7px_7px_0_0_var(--hard)]">
              <div className="pointer-events-none absolute inset-0 dotgrid opacity-25" />
              <span className="sticker relative bg-sun text-ink">🏪 for restaurants, cafés & bakeshops</span>
              <h3 className="relative mt-4 font-display text-3xl leading-tight font-extrabold text-lime sm:text-4xl">
                Get your place on this board.
              </h3>
              <p className="relative mt-2 max-w-xl text-sm text-chalk/75">
                The Local Business Partner plan buys a sponsored spot right here — one placement,
                one local offer, and a monthly performance report. Pilot pricing for a handful of
                Tricity businesses while we tune the results.
              </p>
              <div className="relative mt-5 flex flex-wrap items-center gap-3">
                <Link to="/promote#pricing" className="btn bg-lime">
                  See partner pricing →
                </Link>
                <span className="font-mono text-[11px] text-chalk/60">₹1,999/month · pilot package</span>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="h-full rounded-[24px] border-[2.5px] border-ink bg-card p-6 shadow-[6px_6px_0_0_#FF4FD8]">
              <span className="sticker -rotate-2 bg-pink">how sponsored works</span>
              <ul className="mt-4 space-y-3 text-sm">
                {[
                  "Paid spots always wear the ⭐ sponsored badge — never a stealth edit.",
                  "They float to the top of the relevant city + kind filters.",
                  "Exactly like boosted plans: only the business that paid gets the slot.",
                ].map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-hot">✦</span>
                    <span className="text-ink/85">{t}</span>
                  </li>
                ))}
              </ul>
              <Link to="/promote" className="btn mt-5 w-full bg-lime text-sm">
                Open the promotions page →
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}