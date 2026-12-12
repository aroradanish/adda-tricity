import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PromoBadge, Reveal, SectionHead } from "../components/ui";
import { PACKAGES, type AppEvent, type PromoTier } from "../data";
import { useApp } from "../store";

const TIER_BG: Record<PromoTier, string> = {
  spotlight: "#CBFF3D",
  trending: "#FF4FD8",
  hero: "#6C2BFF",
};

/* launch price list — the exact rates this ships with */
const PRICING = [
  {
    id: "ticketing",
    name: "Paid event ticketing",
    price: "3–5%",
    unit: "platform fee per successful booking",
    emoji: "🎟️",
    color: "#FF4FD8",
    tag: "per ticket",
    perks: [
      "Organiser sets the ticket price",
      "The entire fee and refund terms are shown before checkout",
      "Organiser absorbs the fee or the buyer pays it — your call",
    ],
  },
  {
    id: "pro",
    name: "Organiser Pro",
    price: "₹299",
    unit: "per month",
    emoji: "📈",
    color: "#6C2BFF",
    tag: "introduce after traction",
    perks: [
      "Multiple & recurring plan management",
      "Advanced audience and join analytics",
      "Custom organiser profile",
      "Discounted promotional boosts",
      "Attendee management for paid events",
    ],
  },
  {
    id: "partner",
    name: "Local business partner",
    price: "₹1,999",
    unit: "per month",
    emoji: "🏪",
    color: "#FFC53D",
    tag: "pilot package",
    perks: [
      "A sponsored placement (see the featured spots on Eat-out)",
      "One local offer for the community",
      "A monthly performance report",
      "Starts as a limited trial for a few businesses, priced to results",
    ],
  },
];

const daysLabel = (d: number) => (d === 1 ? "24 hours" : `${d} days`);

export default function Promote() {
  const { events, stats, mode, user, signIn } = useApp();
  const [params] = useSearchParams();

  const mine = useMemo(() => events.filter((e) => e.owned), [events]);
  const mineBoosted = useMemo(() => mine.filter((e) => e.promotion), [mine]);
  const promotedAll = useMemo(
    () => events.filter((e) => e.promotion).sort((a, b) => (b.promotion?.impressions ?? 0) - (a.promotion?.impressions ?? 0)),
    [events],
  );
  /* the monetization dashboard is private to the signed-in organiser */
  const locked = !user;

  const [sel, setSel] = useState<string | null>(() => params.get("event") ?? mine[0]?.id ?? null);
  const [tier, setTier] = useState<PromoTier>("trending");

  const selected = mine.find((e) => e.id === sel) ?? null;
  const pkg = PACKAGES.find((p) => p.tier === tier)!;

  /* live analytics history for the sparkline bars — own boosts only */
  const [hist, setHist] = useState<Record<string, number[]>>({});
  const eventsRef = useRef(events);
  eventsRef.current = events;

  useEffect(() => {
    const t = window.setInterval(() => {
      const active = eventsRef.current.filter((e) => e.owned && e.promotion);
      if (!active.length) return;
      setHist((prev) => {
        const next: Record<string, number[]> = { ...prev };
        for (const e of active) {
          next[e.id] = [...(next[e.id] ?? []), e.promotion!.impressions ?? 0].slice(-14);
        }
        return next;
      });
    }, 2000);
    return () => window.clearInterval(t);
  }, []);

  /* every number below is derived from the organiser's own plans */
  const mineStats = useMemo(() => {
    const s = {
      active: 0,
      spent: 0,
      impressions: 0,
      clicks: 0,
      plans: mine.length,
      going: 0,
      ticketGross: 0,
    };
    for (const e of mine) {
      if (e.promotion) {
        s.active += 1;
        s.spent += e.promotion.spent ?? 0;
        s.impressions += e.promotion.impressions ?? 0;
        s.clicks += e.promotion.clicks ?? 0;
      }
      s.going += e.attendees;
      if (e.price > 0) s.ticketGross += e.price * e.attendees;
    }
    return s;
  }, [mine]);

  const feeLow = Math.round(mineStats.ticketGross * 0.03);
  const feeHigh = Math.round(mineStats.ticketGross * 0.05);

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-8 pb-6 sm:px-6">
      {/* -------- header -------- */}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <span className="sticker -rotate-2 bg-sun">💰 paid promotions · per event</span>
          <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
            Earn the room's <span className="text-hot">attention</span>
          </h1>
          <p className="mt-3 max-w-xl text-inksoft">
            Every boost is attached to one event — a Featured slot on the home board and a higher
            pin on the event map. Only the person who paid gets the placement, and only they see its
            numbers. {stats.events} events and {stats.joins} registrations are on the board right now.
          </p>
        </div>

        {/* boosts are not on sale yet: prices only, no checkout */}
        <div className="min-w-[290px] rounded-[22px] border-[3px] border-ink bg-paper2 p-5 shadow-[7px_7px_0_0_var(--hard)]">
          <p className="label-mono text-inksoft">◈ boosts</p>
          <p className="font-display text-2xl font-extrabold">Not on sale yet</p>
          <p className="mt-1 font-mono text-[11px] leading-relaxed text-inksoft">
            Nothing can be bought yet. Prices are shown so you can plan. Boost booking opens when a
            payment gateway is connected.
          </p>
        </div>
      </div>

      {/* -------- private monetization dashboard -------- */}
      <section id="dashboard" className="mt-12">
        <SectionHead
          kicker="🔒 private · only you"
          title={
            <>
              Your monetization <span className="text-hot">dashboard</span>
            </>
          }
          sub="Boosts, reach, joins and ticketing maths for the plans you host. Tied to your account — nobody else sees these numbers."
        />

        {locked ? (
          <div className="relative overflow-hidden rounded-[26px] border-[3px] border-ink bg-card p-10 text-center shadow-[9px_9px_0_0_var(--hard)]">
            <div className="pointer-events-none absolute inset-0 dotgrid opacity-40" />
            <motion.span
              className="anim-float relative mx-auto grid h-20 w-20 place-items-center rounded-[22px] border-[3px] border-ink bg-sun text-4xl"
              style={{ ["--tilt" as string]: "-6deg" }}
            >
              🔒
            </motion.span>
            <p className="relative mt-5 font-display text-3xl font-extrabold">This page is yours alone</p>
            <p className="relative mx-auto mt-2 max-w-md text-inksoft">
              Sign in and your boost stats, join numbers and ticketing estimates show up here —
              private to your account, on every device.
            </p>
            <button className="btn btn-lg relative mt-6 bg-lime" onClick={() => signIn("/promote")}>
              🔑 Sign in to adda
            </button>
            <p className="relative mt-3 font-mono text-[11px] text-inksoft">
              no card, no spam · sign in with Google or your email
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {mode === "local" && (
              <p className="rounded-xl border-2 border-dashed border-ink/40 bg-paper2 px-3 py-2 font-mono text-[11px] text-inksoft">
                demo mode · no backend connected, numbers are simulated
              </p>
            )}

            {/* stats strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { l: "active boosts", v: mineStats.active, c: "#CBFF3D" },
                { l: "total spent on boosts", v: `₹${mineStats.spent.toLocaleString("en-IN")}`, c: "#FF4FD8" },
                { l: "boost impressions", v: mineStats.impressions.toLocaleString("en-IN"), c: "#2FE6E6" },
                { l: "boost clicks", v: mineStats.clicks.toLocaleString("en-IN"), c: "#FFC53D" },
              ].map((s) => (
                <div key={s.l} className="rounded-2xl border-2 border-ink bg-card px-4 py-3" style={{ boxShadow: `4px 4px 0 ${s.c}` }}>
                  <p className="font-display text-2xl font-extrabold">{s.v}</p>
                  <p className="label-mono text-inksoft">{s.l}</p>
                </div>
              ))}
            </div>

            {/* secondary row: audience + ticketing */}
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border-2 border-ink bg-card px-4 py-3">
                <p className="font-display text-2xl font-extrabold">
                  {mineStats.plans} plans · {mineStats.going.toLocaleString("en-IN")} going
                </p>
                <p className="label-mono text-inksoft">your audience + join stats</p>
              </div>
              <div className="rounded-2xl border-2 border-ink bg-card px-4 py-3">
                <p className="font-display text-2xl font-extrabold">
                  ₹{mineStats.ticketGross.toLocaleString("en-IN")}
                </p>
                <p className="label-mono text-inksoft">gross ticket value on your paid plans</p>
              </div>
              <div className="rounded-2xl border-2 border-ink bg-card px-4 py-3" style={{ boxShadow: "4px 4px 0 #6C2BFF" }}>
                <p className="font-display text-2xl font-extrabold text-violet">
                  ₹{feeLow.toLocaleString("en-IN")}–₹{feeHigh.toLocaleString("en-IN")}
                </p>
                <p className="label-mono text-inksoft">est. 3–5% ticketing fee you'd keep the rest of</p>
              </div>
            </div>

            {/* per-plan boost table — own plans only */}
            {mineBoosted.length > 0 ? (
              <>
                <div className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card shadow-[5px_5px_0_0_var(--hard)]">
                  <div className="hidden grid-cols-[2.4fr_1fr_0.9fr_1fr_1fr_0.8fr] gap-3 border-b-2 border-ink bg-slab px-4 py-2.5 font-mono text-[10px] tracking-widest text-lime uppercase sm:grid">
                    <span>your plan</span>
                    <span>boost</span>
                    <span>days left</span>
                    <span>impressions</span>
                    <span>clicks</span>
                    <span>ctr</span>
                  </div>
                  {mineBoosted.map((e) => {
                    const p = e.promotion!;
                    const ctr = p.impressions ? (((p.clicks ?? 0) / p.impressions) * 100).toFixed(1) : "0.0";
                    return (
                      <div
                        key={e.id}
                        className="grid grid-cols-2 items-center gap-3 border-b-2 border-dashed border-ink/20 px-4 py-3 last:border-0 hover:bg-paper2 sm:grid-cols-[2.4fr_1fr_0.9fr_1fr_1fr_0.8fr]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="text-lg">{e.emoji}</span>
                          <span className="truncate font-bold">{e.title}</span>
                        </span>
                        <span>
                          <PromoBadge tier={p.tier} small />
                        </span>
                        <span className="font-mono text-sm">{p.daysLeft}d</span>
                        <span className="font-mono text-sm">{(p.impressions ?? 0).toLocaleString("en-IN")}</span>
                        <span className="font-mono text-sm">{(p.clicks ?? 0).toLocaleString("en-IN")}</span>
                        <span className="font-mono text-sm font-bold text-violet">{ctr}%</span>
                      </div>
                    );
                  })}
                </div>

                {/* live analytics cards */}
                <div className="grid gap-5 md:grid-cols-2">
                  {mineBoosted.map((e) => (
                    <AnalyticsCard key={e.id} event={e} bars={hist[e.id] ?? []} />
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-[22px] border-2 border-dashed border-ink bg-card p-10 text-center">
                <p className="font-display text-2xl font-extrabold">No boosts running yet 📉</p>
                <p className="mt-2 text-inksoft">
                  {mine.length > 0
                    ? "Pick one of your plans below — a 24-hour boost costs less than a chai round."
                    : "Create an event first, then boost it from here."}
                </p>
                <div className="mt-4 flex justify-center gap-3">
                  <a href="#boost" className="btn bg-lime">
                    Boost a plan ↓
                  </a>
                  <Link to="/create" className="btn bg-card">
                    + Create an event
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* -------- launch pricing -------- */}
      <section id="pricing" className="mt-16">
        <SectionHead
          kicker="launch pricing"
          title={
            <>
              What it costs, <span className="text-violet">up front</span>
            </>
          }
          sub="Recommended starting prices to test — not established market rates for the Tricity. The free tier stays genuinely useful."
        />

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {/* free */}
          <Reveal>
            <div className="flex h-full flex-col rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]">
              <span className="label-mono w-fit rounded-full border-2 border-ink bg-lime px-2.5 py-1 font-bold">
                core product
              </span>
              <span className="mt-3 text-4xl">🆓</span>
              <h3 className="mt-1 font-display text-3xl font-extrabold">Free</h3>
              <p className="font-display text-4xl font-extrabold text-[#3a7d00]">₹0</p>
              <p className="label-mono text-inksoft">for all users</p>
              <ul className="mt-3 space-y-2 text-sm">
                {[
                  "Browse all public plans",
                  "Create and list plans",
                  "Join free plans",
                  "Request to join private plans",
                  "Basic profile and plan sharing",
                ].map((perk) => (
                  <li key={perk} className="flex gap-2">
                    <span className="text-[#3a7d00]">✦</span>
                    <span className="text-ink/85">{perk}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          {/* boost — prices pulled from the live packages */}
          <Reveal delay={0.08}>
            <div
              className="flex h-full flex-col rounded-[22px] border-[3px] border-ink bg-card p-5 shadow-[7px_7px_0_0_var(--hard)]"
              style={{ boxShadow: "7px 7px 0 0 #FF4FD8" }}
            >
              <span className="label-mono w-fit -rotate-2 rounded-full border-2 border-ink bg-pink px-2.5 py-1 font-bold">
                the core paid product
              </span>
              <span className="mt-3 text-4xl">🚀</span>
              <h3 className="mt-1 font-display text-3xl font-extrabold">Boost a plan</h3>
              <div className="mt-2 space-y-1.5">
                {PACKAGES.map((p) => (
                  <div key={p.tier} className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink bg-paper2 px-3 py-2">
                    <span className="flex items-center gap-2">
                      <span>{p.emoji}</span>
                      <span className="font-bold">{p.days === 1 ? "24-hour boost" : "7-day boost"}</span>
                    </span>
                    <span className="font-display text-2xl font-extrabold">₹{p.price}</span>
                  </div>
                ))}
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                {[
                  "Clearly labelled featured placement in the relevant local discovery feeds",
                  "Organisers get basic view and join-request statistics",
                  "Locked to the event that paid — nobody can outbid you mid-slot",
                ].map((perk) => (
                  <li key={perk} className="flex gap-2">
                    <span className="text-pink">✦</span>
                    <span className="text-ink/85">{perk}</span>
                  </li>
                ))}
              </ul>
              <a href="#boost" className="btn mt-auto w-full bg-lime text-sm">
                See the boost prices ↓
              </a>
            </div>
          </Reveal>

          {/* ticketing + pro + partner */}
          {PRICING.map((p, i) => (
            <Reveal key={p.id} delay={0.08 * (i + 1)}>
              <div className="flex h-full flex-col rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]">
                <span
                  className="label-mono w-fit rounded-full border-2 border-ink px-2.5 py-1 font-bold"
                  style={{ background: p.color, color: p.id === "pro" ? "#fff" : "#16121F" }}
                >
                  {p.tag}
                </span>
                <span className="mt-3 text-4xl">{p.emoji}</span>
                <h3 className="mt-1 font-display text-2xl font-extrabold">{p.name}</h3>
                <p
                  className={`font-display text-4xl font-extrabold ${
                    p.id === "ticketing"
                      ? "text-hot"
                      : p.color === "#FFC53D"
                        ? "tone-amber"
                        : "tone-violet"
                  }`}
                >
                  {p.price}
                </p>
                <p className="label-mono text-inksoft">{p.unit}</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex gap-2">
                      <span
                        className={
                          p.color === "#FFC53D"
                            ? "tone-amber"
                            : p.color === "#6C2BFF"
                              ? "tone-violet"
                              : ""
                        }
                        style={p.color === "#FFC53D" || p.color === "#6C2BFF" ? undefined : { color: p.color }}
                      >
                        ✦
                      </span>
                      <span className="text-ink/85">{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* -------- pick event -------- */}
      <section id="boost" className="mt-16">
        <SectionHead
          kicker="step 01"
          title={<>Which plan needs eyes?</>}
          sub="Boost one of yours. Promotions never move between events — each is locked to the plan that paid."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((e) => (
            <button
              key={e.id}
              onClick={() => setSel(e.id)}
              className={`relative overflow-hidden rounded-[20px] border-[2.5px] p-4 text-left transition ${
                sel === e.id
                  ? "border-violet bg-card shadow-[6px_6px_0_0_#6C2BFF]"
                  : "border-ink bg-card hover:bg-paper2"
              }`}
            >
              <div
                className="absolute top-0 right-0 h-full w-2"
                style={{ background: e.promotion ? TIER_BG[e.promotion.tier] : "transparent" }}
              />
              <div className="flex items-center gap-3">
                <span
                  className="grid h-12 w-12 place-items-center rounded-xl border-2 border-ink text-2xl"
                  style={{ backgroundImage: `linear-gradient(135deg, ${e.gradient[0]}, ${e.gradient[1]})` }}
                >
                  {e.emoji}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display font-extrabold">{e.title}</p>
                  <p className="label-mono text-inksoft">
                    {e.city} · {e.attendees}/{e.capacity} going
                  </p>
                </div>
              </div>
              <div className="mt-3">
                {e.promotion ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <PromoBadge tier={e.promotion.tier} small />
                    <span className="font-mono text-[10px] text-inksoft">
                      {e.promotion.daysLeft}d left · {(e.promotion.impressions ?? 0).toLocaleString("en-IN")} impr.
                    </span>
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-inksoft">not promoted yet</span>
                )}
              </div>
              {sel === e.id && (
                <span className="absolute top-3 right-6 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-lime text-xs">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
        {mine.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-ink bg-card p-8 text-center">
            <p className="font-display text-xl font-extrabold">You have no events yet 🙃</p>
            <Link to="/create" className="btn mt-4 bg-lime">
              + Create an event first
            </Link>
          </div>
        )}
      </section>

      {/* -------- packages -------- */}
      <section className="mt-14">
        <SectionHead
          kicker="step 02"
          title={
            <>
              Pick a <span className="text-violet">boost</span>
            </>
          }
          sub={selected ? `Prices for “${selected.title}”` : "Pick a plan above to see its prices."}
        />
        <div className="grid gap-5 md:grid-cols-2 lg:max-w-4xl">
          {PACKAGES.map((p) => (
            <Reveal key={p.tier} delay={PACKAGES.indexOf(p) * 0.08}>
              <button
                onClick={() => setTier(p.tier)}
                disabled={!selected}
                className={`relative flex h-full w-full flex-col rounded-[22px] border-[2.5px] p-5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  tier === p.tier
                    ? "border-ink bg-card shadow-[7px_7px_0_0_var(--hard)]"
                    : "border-ink bg-card/70 hover:bg-card"
                }`}
              >
                <span
                  className="on-bright absolute -top-3 left-4 rotate-[-3deg] rounded-full border-2 border-ink px-2.5 py-1 font-mono text-[10px] font-bold"
                  style={{ background: p.color }}
                >
                  {p.days === 1 ? "STARTER" : "BEST VALUE"}
                </span>
                <span className="text-4xl">{p.emoji}</span>
                <h3 className="mt-2 font-display text-3xl font-extrabold">{p.name}</h3>
                <p
                  className={`font-display text-4xl font-extrabold ${p.color === "#CBFF3D" ? "tone-lime" : ""}`}
                  style={p.color === "#CBFF3D" ? undefined : { color: p.color }}
                >
                  ₹{p.price.toLocaleString("en-IN")}
                </p>
                <p className="label-mono text-inksoft">runs for {daysLabel(p.days)}</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex gap-2">
                      <span className={p.color === "#CBFF3D" ? "tone-lime" : ""} style={p.color === "#CBFF3D" ? undefined : { color: p.color }}>✦</span>
                      <span className="text-ink/85">{perk}</span>
                    </li>
                  ))}
                </ul>
                <span
                  className={`mt-4 rounded-full border-2 border-ink px-4 py-2 text-center font-display text-sm font-bold ${
                    tier === p.tier ? "bg-slab text-lime" : "bg-paper"
                  }`}
                >
                  {tier === p.tier ? "selected ✓" : "choose this"}
                </span>
              </button>
            </Reveal>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-[22px] border-[2.5px] border-ink bg-paper2 p-5 shadow-[5px_5px_0_0_var(--hard)]">
          <div>
            <p className="label-mono text-inksoft">price preview</p>
            <p className="font-display text-xl font-extrabold">
              {selected ? `${pkg.emoji} ${pkg.name} · ₹${pkg.price.toLocaleString("en-IN")}` : "No plan picked yet"}
              {selected && <span className="text-inksoft"> → {selected.title}</span>}
            </p>
          </div>
          <p className="label-mono ml-auto rounded-full border-2 border-ink bg-card px-4 py-2 font-bold text-inksoft">
            🔒 not on sale yet
          </p>
          <p className="w-full font-mono text-[11px] text-inksoft">
            Boost booking opens after a payment gateway is connected. Nothing is charged today.
          </p>
        </div>
      </section>

      {/* -------- leaderboard -------- */}
      <section className="mt-14">
        <SectionHead
          kicker="this week's reach"
          title={<>Boosts, in numbers 📈</>}
          sub="Aggregate performance of your own boosts. Delivery numbers stay private — visitors only ever see the placement itself."
        />
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { l: "plans in the featured row", v: promotedAll.length.toLocaleString("en-IN"), c: "#CBFF3D" },
            {
              l: "impressions served",
              v: mineBoosted.reduce((n, e) => n + (e.promotion?.impressions ?? 0), 0).toLocaleString("en-IN"),
              c: "#FF4FD8",
            },
            {
              l: "clicks into plan pages",
              v: mineBoosted.reduce((n, e) => n + (e.promotion?.clicks ?? 0), 0).toLocaleString("en-IN"),
              c: "#2FE6E6",
            },
          ].map((s) => (
            <div
              key={s.l}
              className="rounded-2xl border-2 border-ink bg-card px-4 py-5"
              style={{ boxShadow: `5px 5px 0 ${s.c}` }}
            >
              <p className="font-display text-3xl font-extrabold">{s.v}</p>
              <p className="label-mono text-inksoft">{s.l}</p>
            </div>
          ))}
        </div>
        {promotedAll.length === 0 && (
          <p className="mt-4 rounded-2xl border-2 border-dashed border-ink bg-card p-6 text-center text-inksoft">
            Nobody's boosted yet — your plan could be first in the Featured row.
          </p>
        )}
      </section>

      {/* -------- why -------- */}
      <section className="mt-14 grid gap-4 md:grid-cols-3">
        {[
          { i: "🎯", t: "Geo-locked to the Tricity", d: "Your budget burns in Mohali, Chandigarh & Panchkula — nowhere else." },
          { i: "📊", t: "Real-time reporting", d: "Impressions, joins and CTR tick up in your private dashboard while the boost runs." },
          { i: "🏷️", t: "Featured, never sneaky", d: "Boosted plans sit in the Featured row — no pop-ups, no banner ads, just the placement." },
        ].map((f) => (
          <div key={f.t} className="rounded-[20px] border-2 border-ink bg-card p-5 shadow-[4px_4px_0_0_var(--hard)]">
            <span className="text-3xl">{f.i}</span>
            <h3 className="mt-2 font-display text-xl font-extrabold">{f.t}</h3>
            <p className="mt-1 text-sm text-inksoft">{f.d}</p>
          </div>
        ))}
      </section>

    </div>
  );
}

function AnalyticsCard({ event, bars }: { event: AppEvent; bars: number[] }) {
  const p = event.promotion!;
  const ctr = p.impressions ? (((p.clicks ?? 0) / p.impressions) * 100).toFixed(1) : "0.0";
  const max = Math.max(1, ...bars);

  return (
    <div className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card shadow-[5px_5px_0_0_var(--hard)]">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-4 py-3"
        style={{ background: TIER_BG[p.tier] }}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-xl">{event.emoji}</span>
          <span className="truncate font-display font-extrabold text-ink">{event.title}</span>
        </span>
        <PromoBadge tier={p.tier} small />
      </div>

      <div className="grid grid-cols-3 divide-x-2 divide-dashed divide-ink/20 border-b-2 border-dashed border-ink/20">
        {[
          { l: "impressions", v: (p.impressions ?? 0).toLocaleString("en-IN") },
          { l: "clicks", v: (p.clicks ?? 0).toLocaleString("en-IN") },
          { l: "ctr", v: `${ctr}%` },
        ].map((s) => (
          <div key={s.l} className="px-4 py-3 text-center">
            <p className="font-display text-xl font-extrabold">{s.v}</p>
            <p className="label-mono text-inksoft">{s.l}</p>
          </div>
        ))}
      </div>

      <div className="px-4 py-4">
        <div className="flex items-end justify-between">
          <p className="label-mono text-inksoft">impressions · last {Math.max(bars.length, 1)} reads</p>
          <p className="font-mono text-[11px] text-hot">
            {p.daysLeft}d left · ₹{p.spent ?? 0} spent
          </p>
        </div>
        <div className="mt-3 flex h-24 items-end gap-1.5 rounded-xl border-2 border-ink bg-paper2 p-2">
          {bars.length === 0 ? (
            <p className="m-auto font-mono text-[11px] text-inksoft">collecting first reads…</p>
          ) : (
            bars.map((v, i) => (
              <motion.div
                key={i}
                className="flex-1 rounded-t-sm border border-ink"
                style={{ background: TIER_BG[p.tier] }}
                initial={{ height: 4 }}
                animate={{ height: `${Math.max(6, (v / max) * 100)}%` }}
                transition={{ duration: 0.6 }}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
