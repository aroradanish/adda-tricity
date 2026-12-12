import { AnimatePresence, motion } from "framer-motion";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type HeroBanner as Banner } from "../api";
import { EventCard } from "../components/EventCard";
import { EventMap } from "../components/EventMap";
import { HeroBanner } from "../components/HeroBanner";
import { Marquee, Reveal, SectionHead } from "../components/ui";
import { CATEGORIES, CITIES, PACKAGES, type AppEvent, type Category, type City } from "../data";
import { useApp } from "../store";

/* word colours are classes, not inline hexes, so dark mode can lift the violet */
const HEAD = [
  { w: "AAJ", c: "text-ink" },
  { w: "KYA", c: "text-violet" },
  { w: "SCENE", c: "text-hot" },
  { w: "HAI?", c: "text-ink" },
];

const TICKER = [
  "🚗 6 AM sunrise convoy leaves Sector 9",
  "🏠 rooftop sufi night — 34 going",
  "🪩 farmhouse rave · shuttle from CHD",
  "🌴 sunday brunch + catan table open",
  "🎸 basement punk night, 4 bands",
  "✨ 3 plans featured today",
  "❤️ 4,212 reactions this week",
  "🚐 carpool to the hills forming now",
];

const rank = (e: AppEvent) => {
  if (!e.promotion) return e.live ? 3 : 4;
  return e.promotion.tier === "hero" ? 0 : e.promotion.tier === "trending" ? 1 : 2;
};

export default function Home() {
  const { events, feed } = useApp();
  const [city, setCity] = useState<City | "All Tricity">("All Tricity");
  const [cat, setCat] = useState<Category | "All">("All");
  const [q, setQ] = useState("");
  const [when, setWhen] = useState<"Any time" | "Today" | "This weekend">("Any time");
  const [freeOnly, setFreeOnly] = useState(false);
  const [banners, setBanners] = useState<Banner[]>([]);

  /* moving between homepage sections glides instead of snapping */
  const glideTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  };

  /* the hero ad slot is admin-published; no banner means an empty, labelled slot */
  useEffect(() => {
    let alive = true;
    void api<{ banners: Banner[] }>("/api/banners").then((res) => {
      if (!alive || res.status !== 200) return;
      setBanners(res.data?.banners ?? []);
    });
    return () => {
      alive = false;
    };
  }, []);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const today = new Date().toDateString();
    const filtered = events.filter((e) => {
      if (city !== "All Tricity" && e.city !== city) return false;
      if (cat !== "All" && e.category !== cat) return false;
      if (freeOnly && e.price > 0) return false;
      if (when !== "Any time") {
        const d = new Date(e.startsAt);
        if (when === "Today" && d.toDateString() !== today) return false;
        if (when === "This weekend" && d.getDay() !== 0 && d.getDay() !== 6) return false;
      }
      if (!needle) return true;
      const hay = `${e.title} ${e.area} ${e.city} ${e.blurb} ${e.vibes.join(" ")} ${e.host.name} ${e.category}`.toLowerCase();
      return hay.includes(needle);
    });
    return filtered.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
  }, [events, city, cat, q, when, freeOnly]);

  /* boosted plans get their own Featured row — the card itself carries no
     "promoted" label anywhere public */
  const featuredList = useMemo(() => list.filter((e) => e.promotion), [list]);
  const feedList = useMemo(() => list.filter((e) => !e.promotion), [list]);

  const hasFilters =
    city !== "All Tricity" || cat !== "All" || q.trim() !== "" || when !== "Any time" || freeOnly;

  return (
    <div>
      {/* ============ HERO ============ */}
      <section className="relative pt-7 sm:pt-12">
        <div className="pointer-events-none absolute inset-0 dotgrid opacity-45" />
        <div className="anim-gradient pointer-events-none absolute -top-24 -left-24 h-[420px] w-[420px] rounded-full bg-lime/40 blur-3xl" />
        <div
          className="anim-gradient pointer-events-none absolute -top-16 right-0 h-[380px] w-[380px] rounded-full bg-pink/30 blur-3xl"
          style={{ animationDelay: "2s" }}
        />

        <div className="relative mx-auto max-w-[1480px] px-3 sm:px-5">
          {/* one wide hero panel: copy on the left, the promotion visual on the right */}
          <div
            className="hero-panel relative overflow-hidden rounded-[30px] border-[3px] border-ink shadow-[10px_10px_0_0_var(--hard)]"
          >
            <div className="pointer-events-none absolute inset-0 dotgrid opacity-25" />

            <div className="relative grid lg:grid-cols-[2fr_3fr]">
              {/* copy */}
              <div className="self-center px-6 pt-12 pb-11 sm:px-12 sm:py-20 lg:py-24">
                <motion.span
                  initial={{ opacity: 0, y: -10, rotate: -6 }}
                  animate={{ opacity: 1, y: 0, rotate: -2 }}
                  transition={{ duration: 0.5 }}
                  className="sticker bg-cyan"
                >
                  📍 Mohali · Chandigarh · Panchkula
                </motion.span>

                <h1
                  aria-label="Aaj kya scene hai? Find and create events across Chandigarh, Mohali and Panchkula"
                  className="mt-5 font-display text-[12.5vw] leading-[0.86] font-extrabold sm:text-6xl lg:text-[4.5rem]"
                >
                  {HEAD.map((h, i) => (
                    <Fragment key={h.w}>
                      <motion.span
                        aria-hidden="true"
                        className={`mr-2.5 inline-block ${h.c}`}
                        style={{ textShadow: "4px 4px 0 rgba(22,18,31,.1)" }}
                        initial={{ opacity: 0, y: 50, rotate: -6 }}
                        animate={{ opacity: 1, y: 0, rotate: i % 2 ? 1.5 : -1.5 }}
                        transition={{ delay: 0.08 * i, type: "spring", stiffness: 140, damping: 12 }}
                      >
                        {h.w}
                      </motion.span>
                      {/* break after "KYA" so wide screens read AAJ KYA / SCENE HAI? */}
                      {i === 1 && <br className="hidden sm:block" />}
                    </Fragment>
                  ))}
                </h1>
                <span aria-hidden className="mt-1.5 block h-2.5 w-40 -rotate-2 rounded-full bg-sun" />

                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.45 }}
                  className="mt-4 max-w-xl text-base leading-snug text-inksoft sm:text-lg"
                >
                  Find and create <span className="font-bold text-ink">house parties, long drives,
                  meetups and weekend plans</span> across Mohali, Chandigarh and Panchkula — planned
                  by the people who actually show up.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.55 }}
                  className="mt-7 flex flex-wrap items-center gap-3"
                >
                  <a
                    href="#feed"
                    onClick={(e) => {
                      e.preventDefault();
                      glideTo("feed");
                    }}
                    className="btn bg-lime px-5 py-2.5 text-sm"
                  >
                    🔍 Browse upcoming events →
                  </a>
                  <Link to="/create" className="btn bg-card px-5 py-2.5 text-sm">
                    ＋ Create an event
                  </Link>
                </motion.div>
              </div>

              {/* promo visual — admin banners, or the labelled empty slot */}
              <div className="group relative min-h-[400px] sm:min-h-[540px] lg:min-h-[700px]">
                <HeroBanner banners={banners} />
              </div>
            </div>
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

      {/* ============ FEED ============ */}
      <section id="feed" className="mx-auto max-w-[1280px] px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead
            kicker="Discover upcoming events"
            title={
              <>
                Plans worth <span className="text-hot">leaving home</span> for
              </>
            }
            sub="Search and filter the Tricity board. Featured plans are boosted by local organisers; everything else ranks on demand."
          />
          <div className="mb-8 flex items-center gap-2">
            <span className="sticker bg-lime">{list.length} plans</span>
            <span className="sticker bg-card">↻ updates live</span>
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
              {(["Any time", "Today", "This weekend"] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => setWhen(w)}
                  className={`btn px-3 py-1.5 text-xs ${when === w ? "bg-violet text-white" : "bg-paper"}`}
                >
                  {w === "Today" ? "📅" : w === "This weekend" ? "🎉" : "🗓"} {w}
                </button>
              ))}
              <button
                onClick={() => setFreeOnly((f) => !f)}
                className={`btn px-3 py-1.5 text-xs ${freeOnly ? "bg-lime text-ink" : "bg-paper"}`}
                title="Only show free plans"
              >
                ₹0 free only
              </button>
              {hasFilters && (
                <button
                  className="btn px-3 py-1.5 text-xs bg-card"
                  onClick={() => {
                    setQ("");
                    setCity("All Tricity");
                    setCat("All");
                    setWhen("Any time");
                    setFreeOnly(false);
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
                className={`btn px-4 py-2 text-sm ${
                  city === c ? "bg-slab text-lime" : "bg-card"
                }`}
              >
                {c === "All Tricity" ? "🌎 " : ""}
                {c}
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
                className={`btn shrink-0 px-4 py-2 text-sm ${
                  cat === c.name ? "on-bright" : "bg-card"
                }`}
                style={cat === c.name ? { background: c.color } : undefined}
              >
                {c.emoji} {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* ---------- featured row (organiser-boosted) ---------- */}
        {featuredList.length > 0 && (
          <div className="mb-9">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <span className="sticker bg-sun">✦ featured</span>
              <p className="text-sm text-inksoft">
                Boosted by local organisers — pinned to the top of the Tricity board.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence mode="popLayout">
                {featuredList.map((e, i) => (
                  <motion.div
                    key={e.id}
                    layout
                    initial={{ opacity: 0, y: 24, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.3) }}
                  >
                    <EventCard event={e} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* grid */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {feedList.map((e, i) => (
              <motion.div
                key={e.id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.3) }}
              >
                <EventCard event={e} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {list.length === 0 && (
          <div className="rounded-[22px] border-[2.5px] border-dashed border-ink bg-card p-10 text-center">
            <p className="font-display text-2xl font-extrabold">Nothing here yet 👀</p>
            <p className="mt-2 text-inksoft">
              Be the first — create an event for this filter.
            </p>
            <Link to="/create" className="btn mt-5 bg-lime">
              + Create an event
            </Link>
          </div>
        )}
      </section>

      {/* ============ LIVE MAP ============ */}
      <section className="mx-auto mt-20 max-w-[1280px] px-4 sm:px-6">
        <Reveal>
          <div className="overflow-hidden rounded-[26px] border-[3px] border-ink bg-paper2 shadow-[9px_9px_0_0_var(--hard)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-[2.5px] border-ink bg-card px-5 py-4">
              <div>
                <p className="label-mono text-violet">event map · tricity</p>
                <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
                  Where the plans are 📍
                </h2>
              </div>
              <Link to="/map" className="btn bg-cyan text-sm">
                Open full map →
              </Link>
            </div>

            <div className="relative h-[420px]">
              <div className="absolute inset-0">
                <EventMap
                  events={events}
                  interactive={false}
                />
              </div>
              <div className="pointer-events-none absolute top-4 left-4 flex flex-col gap-2">
                <span className="sticker bg-lime">📍 {events.length} event pins</span>
                <span className="sticker bg-card">📍 tap a pin to open it</span>
                <span className="sticker bg-sun">✦ featured plans up top</span>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ============ HOW IT WORKS ============ */}
      <section className="mx-auto mt-20 max-w-[1280px] px-4 sm:px-6">
        <SectionHead
          kicker="how this works"
          title={
            <>
              Three steps, zero <span className="text-violet">group-chat chaos</span>
            </>
          }
          align="center"
        />
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              n: "01",
              emoji: "🪧",
              t: "Create the event",
              d: "Title, venue pin, date and vibe. It's on the Tricity board in about a minute.",
              c: "#CBFF3D",
            },
            {
              n: "02",
              emoji: "🤝",
              t: "People register",
              d: "One tap to register, with a count of who's coming and a group chat for the plan.",
              c: "#FF4FD8",
            },
            {
              n: "03",
              emoji: "🪩",
              t: "Actually go",
              d: "Exact venue pin, organiser contact and a safety checklist — no guesswork.",
              c: "#2FE6E6",
            },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1}>
              <div className="relative h-full rounded-[22px] border-[2.5px] border-ink bg-card p-6 shadow-[5px_5px_0_0_var(--hard)]">
                <span
                  className="absolute -top-4 -right-3 rotate-6 font-display text-4xl font-extrabold"
                  style={{ color: s.c, WebkitTextStroke: "2px var(--color-ink)" }}
                >
                  {s.n}
                </span>
                <span
                  className="grid h-14 w-14 place-items-center rounded-2xl border-[2.5px] border-ink text-3xl"
                  style={{ background: s.c }}
                >
                  {s.emoji}
                </span>
                <h3 className="mt-4 font-display text-2xl font-extrabold">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-inksoft">{s.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ LIVE ACTIVITY ============ */}
      <section className="mx-auto mt-20 max-w-[1280px] px-4 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <div className="h-full rounded-[24px] border-[2.5px] border-ink bg-slab p-6 text-chalk shadow-[7px_7px_0_0_#6C2BFF]">
              <p className="label-mono text-lime">⚡ happening right now</p>
              <h2 className="mt-2 font-display text-3xl leading-tight font-extrabold">
                The board never
                <br />
                stops moving.
              </h2>
              <ul className="mt-5 space-y-3">
                <AnimatePresence initial={false}>
                  {feed.slice(0, 5).map((f) => (
                    <motion.li
                      key={f.id}
                      layout
                      initial={{ opacity: 0, x: -24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: "spring", stiffness: 300, damping: 28 }}
                      className="flex items-center gap-3 rounded-xl border border-paper/15 bg-paper/5 px-3 py-2 text-sm"
                    >
                      <span className="text-lg">{f.emoji}</span>
                      <span className="min-w-0 flex-1 truncate">{f.text}</span>
                      <span className="font-mono text-[10px] text-lime">{f.city}</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
                {feed.length === 0 && (
                  <li className="font-mono text-xs text-chalk/50">waking up the neighbourhood…</li>
                )}
              </ul>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div
              className="anim-gradient relative h-full overflow-hidden rounded-[24px] border-[3px] border-ink p-7 shadow-[7px_7px_0_0_var(--hard)]"
              style={{ backgroundImage: "linear-gradient(135deg,#6C2BFF,#FF2E86 55%,#FF7A1A)" }}
            >
              <div className="absolute inset-0 hatch opacity-30" />
              <div className="relative">
                <span className="sticker mb-4 bg-card">✦ featured placement</span>
                <h2 className="font-display text-4xl leading-[0.95] font-extrabold text-white drop-shadow-[3px_3px_0_rgba(22,18,31,.6)]">
                  Want every
                  <br />
                  eye on your event?
                </h2>
                <p className="mt-3 max-w-md text-white/90">
                  Boost it across the Tricity. Boosted plans land in the Featured row up top and
                  rise up the live map — the rest of the board can't buy that spot.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link to="/promote" className="btn btn-lg bg-lime">
                    Boost an event →
                  </Link>
                  <span className="font-mono text-sm text-white">
                    from ₹{Math.min(...PACKAGES.map((p) => p.price))} · live in 10 sec
                  </span>
                </div>
                <div className="mt-8 grid max-w-md grid-cols-2 gap-3">
                  {PACKAGES.map((p) => (
                    <div
                      key={p.tier}
                      className="rounded-2xl border-2 border-ink bg-card/95 px-3 py-3 text-center"
                    >
                      <p className="font-display text-xl font-extrabold" style={{ color: p.color === "#CBFF3D" ? "#3a7d00" : p.color }}>
                        ₹{p.price}
                      </p>
                      <p className="label-mono text-ink">{p.days === 1 ? "24-hour boost" : "7-day boost"}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}