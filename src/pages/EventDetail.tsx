import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { trackEventView } from "../api";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { EventCard, JoinButton } from "../components/EventCard";
import { EventChat } from "../components/EventChat";
import { EventMap } from "../components/EventMap";
import { ManageEvent } from "../components/ManageEvent";
import { TermsModal } from "../components/TermsModal";
import { Avatar, LivePill, Reveal, Tilt } from "../components/ui";
import { SAFETY_ITEMS, catOf, fmtDate, priceLabel, type AppEvent } from "../data";
import { useSeo } from "../seo";
import { categorySlug, citySlug, eventSeo, notFoundSeo } from "../seoMeta";
import { useApp } from "../store";

/** "Happening now" is derived from the clock, never a stored flag. */
const isOnNow = (ev: AppEvent) => {
  const start = new Date(ev.startsAt).getTime();
  return Date.now() >= start - 30 * 60_000 && Date.now() <= start + 4 * 3600_000;
};

export default function EventDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { events, joined, saved, toggleSave, pushToast, stats, user, replaceEvent } = useApp();
  const ev = events.find((e) => e.id === id);
  const [termsOpen, setTermsOpen] = useState(false);
  /* the create wizard sends { created: true } so the organiser sees a clear
     confirmation on the page they land on */
  const justCreated = (useLocation().state as { created?: boolean } | null)?.created === true;
  const [showCreated, setShowCreated] = useState(justCreated);

  /* a real page view for the organiser's report; the host's own visits do not count */
  useEffect(() => {
    if (ev && !ev.owned) trackEventView(ev.id);
  }, [ev?.id, ev?.owned]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  useSeo(ev ? eventSeo(ev, origin) : notFoundSeo(origin));

  if (!ev) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="font-display text-7xl font-extrabold">🫠</p>
        <h1 className="mt-4 font-display text-3xl font-extrabold">This event isn't here</h1>
        <p className="mt-2 text-inksoft">
          It may have been removed by the organiser, or the link is wrong.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/" className="btn bg-lime">← Back to upcoming events</Link>
          <Link to="/help" className="btn bg-card">Get help</Link>
        </div>
      </div>
    );
  }

  const cat = catOf(ev.category);
  const isIn = joined.includes(ev.id);
  const pct = Math.round((ev.attendees / ev.capacity) * 100);
  const cancelled = ev.status === "cancelled";
  const completed = ev.status === "completed";
  const closed = cancelled || completed;
  const happening = !closed && isOnNow(ev);
  const safetyDone = SAFETY_ITEMS.filter((i) => ev.safety?.[i.key]);
  const safetyMissing = SAFETY_ITEMS.filter((i) => !ev.safety?.[i.key]);
  const similar = events
    .filter((e) => e.id !== ev.id && e.city === ev.city && e.status !== "cancelled")
    .slice(0, 3);
  const canManage = ev.owned || user?.role === "admin";
  /* the same pin the map shows — Google Maps opens on it, nothing extra is stored */
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${ev.lat},${ev.lng}`;

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      pushToast({ emoji: "🔗", title: "Link copied", sub: "Send it to the group chat", color: "#2FE6E6" });
    } catch {
      pushToast({ emoji: "🔗", title: "Copy this URL", sub: window.location.href, color: "#2FE6E6" });
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-6 sm:px-6">
      <button className="label-mono mb-2 font-bold text-inksoft hover:text-violet" onClick={() => nav(-1)}>
        ← back
      </button>

      <nav aria-label="Breadcrumb" className="label-mono mb-4 flex flex-wrap items-center gap-1.5 text-inksoft">
        <Link to="/" className="hover:text-violet">adda.</Link>
        <span aria-hidden>/</span>
        <Link to={`/events-in/${citySlug(ev.city)}`} className="hover:text-violet">
          {ev.city}
        </Link>
        <span aria-hidden>/</span>
        <Link
          to={`/events-in/${citySlug(ev.city)}/${categorySlug(ev.category)}`}
          className="hover:text-violet"
        >
          {ev.category}
        </Link>
      </nav>

      {cancelled && (
        <div className="mb-4 rounded-2xl border-[3px] border-ink bg-hot px-4 py-3 text-white">
          <b>This event was cancelled by the organiser.</b>{" "}
          {ev.cancelledReason ? <span>Reason: {ev.cancelledReason}</span> : null} Registration is closed.
        </div>
      )}
      {showCreated && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border-[3px] border-ink bg-lime px-4 py-3">
          <span className="text-sm font-bold">🎉 Your event is live. Share the link so people can register.</span>
          <button onClick={share} className="btn bg-card px-3 py-1.5 text-xs">
            🔗 copy link
          </button>
          <button
            onClick={() => setShowCreated(false)}
            aria-label="Dismiss confirmation"
            className="ml-auto grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-card text-sm"
          >
            ✕
          </button>
        </div>
      )}
      {completed && (
        <div className="mb-4 rounded-2xl border-[3px] border-ink bg-cyan px-4 py-3">
          <b>This event has wrapped.</b> The page stays up so attendees can find each other again.
        </div>
      )}

      {/* ---------- banner ---------- */}
      <motion.header
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="anim-gradient relative overflow-hidden rounded-[26px] border-[3px] border-ink shadow-[9px_9px_0_0_var(--hard)]"
        style={{ backgroundImage: `linear-gradient(135deg, ${ev.gradient[0]}, ${ev.gradient[1]})` }}
      >
        <div className="absolute inset-0 hatch opacity-30" />
        {ev.cover && (
          <>
            <img
              src={ev.cover}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/30 to-ink/10" />
          </>
        )}
        {!ev.cover && (
          <span
            className="absolute -right-4 -bottom-8 select-none text-[150px] leading-none drop-shadow-[6px_6px_0_rgba(22,18,31,.4)] sm:text-[210px]"
            aria-hidden
          >
            {ev.emoji}
          </span>
        )}

        <div className="relative flex min-h-[240px] flex-col justify-between gap-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="sticker on-bright" style={{ background: cat.color }}>
              {cat.emoji} {ev.category}
            </span>
            {happening && <LivePill label="HAPPENING NOW" />}
            <span className="sticker bg-card">{priceLabel(ev.price)}</span>
            {ev.host.verified && <span className="sticker bg-cyan">✓ verified organiser</span>}
          </div>

          <div>
            <h1 className="max-w-3xl font-display text-4xl leading-[0.92] font-extrabold text-white drop-shadow-[4px_4px_0_rgba(22,18,31,.55)] sm:text-6xl">
              {ev.title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-white">
              <span className="sticker text-ink">📍 {ev.area}, {ev.city}</span>
              <span className="sticker bg-slab text-lime">🗓 {fmtDate(ev.startsAt)}</span>
              <span className="sticker bg-slab text-lime">
                👥 {ev.attendees}/{ev.capacity} registered
              </span>
            </div>
          </div>
        </div>
      </motion.header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* ---------- left ---------- */}
        <div className="space-y-5">
          <div className="rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]">
            <div className="flex items-center gap-3 border-b-2 border-dashed border-ink/20 pb-4">
              <Avatar initials={ev.host.initials} color={ev.host.color} size={46} />
              <div>
                <p className="font-display text-lg font-extrabold">
                  {ev.host.name}{" "}
                  {ev.host.verified ? (
                    <span className="text-violet" title="Identity checked by an adda moderator">✓</span>
                  ) : (
                    <span className="ml-1 rounded-full border-2 border-ink bg-paper px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider">
                      not verified
                    </span>
                  )}
                </p>
                <p className="label-mono text-inksoft">organiser · {ev.city}</p>
              </div>
              <Link to="/safety" className="btn ml-auto hidden bg-paper px-3 py-1.5 text-xs sm:inline-flex">
                🛡️ Safety &amp; trust
              </Link>
            </div>

            <div className="mt-4 space-y-3 leading-relaxed text-ink/85">
              <p className="text-lg font-medium">{ev.blurb}</p>
              {ev.about
                .filter((p) => p !== ev.blurb)
                .map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {ev.vibes.map((v) => (
                <span key={v} className="sticker bg-paper2 text-xs">
                  # {v}
                </span>
              ))}
            </div>
          </div>

          {/* ---------- organiser photo gallery ---------- */}
          {ev.photos && ev.photos.length > 0 && (
            <section
              className="rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]"
              aria-labelledby="event-photos"
            >
              <h2 id="event-photos" className="font-display text-2xl font-extrabold">
                Photos from the organiser
              </h2>
              <p className="mt-1 text-sm text-inksoft">
                {ev.photos.length} shot{ev.photos.length === 1 ? "" : "s"} posted for this plan — tap one to open it full size.
              </p>
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ev.photos.map((src, i) => (
                  <li key={src}>
                    <a
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="group block overflow-hidden rounded-xl border-2 border-ink shadow-[3px_3px_0_0_var(--hard)]"
                    >
                      <img
                        src={src}
                        alt={`Event photo ${i + 1}`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-[1.04]"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ---------- structured event information ---------- */}
          <section
            className="rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]"
            aria-labelledby="event-info"
          >
            <h2 id="event-info" className="font-display text-2xl font-extrabold">Event information</h2>
            <p className="mt-1 text-sm text-inksoft">Everything confirmed by the organiser, in one place.</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { l: "Date and time", v: fmtDate(ev.startsAt), i: "🗓" },
                {
                  l: "Venue",
                  v: ev.venueNote ? `${ev.venueNote} · ${ev.area}, ${ev.city}` : `${ev.area}, ${ev.city}`,
                  i: "📍",
                },
                { l: "Entry", v: priceLabel(ev.price), i: "🎟" },
                { l: "Capacity", v: `${ev.attendees} registered of ${ev.capacity}`, i: "👥" },
                {
                  l: "Pin accuracy",
                  v: ev.venueExact ? "Exact venue placed by the organiser" : "Approximate area — confirm the address in chat",
                  i: "🧭",
                },
                { l: "Organiser", v: ev.host.verified ? "Verified by adda" : "Unverified account", i: "✅" },
              ].map((row) => (
                <div key={row.l} className="rounded-xl border-2 border-ink/15 bg-paper px-3 py-2">
                  <dt className="label-mono text-inksoft">{row.i} {row.l}</dt>
                  <dd className="text-sm font-bold">{row.v}</dd>
                </div>
              ))}
            </dl>

            {ev.price > 0 && (
              <p className="mt-3 rounded-xl border-2 border-dashed border-ink/40 bg-paper2 px-3 py-2 text-xs text-inksoft">
                Paid entry is arranged directly with the organiser at this stage — adda does not
                process payments yet. Confirm the amount, what it covers and the refund terms in the
                group chat before paying anyone.
              </p>
            )}

            <div className="mt-4 rounded-xl border-2 border-ink/15 bg-paper p-3">
              <p className="text-sm font-bold">Safety checklist</p>
              <p className="mt-1 text-xs text-inksoft">
                Self-declared by the organiser — not an inspection or certification.
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {safetyDone.map((i) => (
                  <li key={i.key} className="rounded-full border-2 border-ink bg-lime px-2 py-0.5 text-[11px] font-bold">
                    ✓ {i.label}
                  </li>
                ))}
                {safetyDone.length === 0 && (
                  <li className="rounded-full border-2 border-ink bg-paper2 px-2 py-0.5 text-[11px]">
                    The organiser hasn't filled this in
                  </li>
                )}
              </ul>
              {safetyMissing.length > 0 && safetyDone.length > 0 && (
                <p className="mt-2 text-[11px] text-inksoft">
                  Not confirmed: {safetyMissing.map((i) => i.label.toLowerCase()).join(", ")}.
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {ev.terms && (
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="btn bg-sun px-3 py-1.5 text-xs"
                >
                  📜 Terms &amp; conditions
                </button>
              )}
              <Link to="/safety" className="btn bg-cyan px-3 py-1.5 text-xs">
                🛡️ Report a safety issue
              </Link>
              <a href="tel:112" className="btn bg-card px-3 py-1.5 text-xs">
                📞 Emergency: 112
              </a>
              <Link to="/help" className="btn bg-paper px-3 py-1.5 text-xs">
                What should I check before going?
              </Link>
            </div>
          </section>

          {/* going — counts only; names belong to the organiser */}
          <div className="rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl font-extrabold">
                Who's registered
                <span className="ml-2 font-mono text-sm font-bold text-violet">
                  {ev.attendees}/{ev.capacity}
                </span>
              </h3>
              <span className="sticker bg-sun">{pct}% full</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from({ length: Math.min(10, ev.attendees) }).map((_, i) => (
                <Avatar key={i} initials="•" color={["#6C2BFF", "#FF4FD8", "#2FE6E6", "#FF7A1A"][i % 4]!} size={30} />
              ))}
              {ev.attendees > 10 && (
                <span className="sticker bg-paper2 text-xs">+{ev.attendees - 10} more</span>
              )}
              {ev.attendees === 0 && (
                <span className="text-sm text-inksoft">No one has registered yet — be the first.</span>
              )}
            </div>
            <p className="mt-4 rounded-xl border-2 border-dashed border-ink/40 bg-paper2 px-3 py-2 text-xs text-inksoft">
              🛡 For privacy, the attendee list is visible to the organiser only. Tell a friend
              where you're going, and share your live location with someone you trust if you're
              meeting people for the first time.
            </p>
            {canManage && (
              <Link
                to={user?.role === "admin" ? "/duck?tab=attendees" : "/dashboard"}
                className="btn mt-3 bg-lime px-3 py-1.5 text-xs"
              >
                {user?.role === "admin"
                  ? "See the attendee list in the moderator console →"
                  : "See the attendee list in your dashboard →"}
              </Link>
            )}
          </div>

          <EventChat eventId={ev.id} unlocked={isIn && !closed} />
        </div>

        {/* ---------- right rail ---------- */}
        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-[22px] border-[3px] border-ink bg-paper p-5 shadow-[7px_7px_0_0_var(--hard)]">
            <div className="space-y-3">
              {[
                { i: "🗓", l: "When", v: fmtDate(ev.startsAt) },
                { i: "📍", l: "Where", v: `${ev.area}, ${ev.city}` },
                { i: "🎟", l: "Entry", v: priceLabel(ev.price) },
                { i: "👥", l: "Registered", v: `${ev.attendees} of ${ev.capacity}` },
              ].map((row) => (
                <div key={row.l} className="flex items-center gap-3 rounded-xl bg-card px-3 py-2.5">
                  <span className="text-xl">{row.i}</span>
                  <div className="min-w-0">
                    <p className="label-mono text-inksoft">{row.l}</p>
                    <p className="truncate text-sm font-bold">{row.v}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex justify-between font-mono text-[11px]">
                <span>{pct}% full</span>
                <span>{Math.max(0, ev.capacity - ev.attendees)} spots left</span>
              </div>
              <div className="h-5 overflow-hidden rounded-full border-2 border-ink bg-card">
                <motion.div
                  className="h-full"
                  style={{ background: cat.color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <JoinButton event={ev} big className="w-full" />
              <button className="btn bg-card" onClick={share}>
                🔗 Share this event
              </button>
              <button
                className="btn bg-paper"
                onClick={() => {
                  const isSaved = saved.includes(ev.id);
                  toggleSave(ev.id);
                  pushToast({
                    emoji: isSaved ? "🔖" : "✓",
                    title: isSaved ? "Removed from saved" : "Saved for later",
                    sub: ev.title,
                    color: isSaved ? "#FF4FD8" : "#CBFF3D",
                  });
                }}
                aria-pressed={saved.includes(ev.id)}
              >
                {saved.includes(ev.id) ? "🔖 Saved" : "🔖 Save event"}
              </button>
              {ev.owned && (
                <Link to={`/promote?event=${ev.id}`} className="btn bg-violet text-white">
                  🚀 Promote this event
                </Link>
              )}
            </div>

            <p className="mt-3 text-center font-mono text-[10px] text-inksoft">
              {stats.events} live events · {stats.joins} registrations across the Tricity
            </p>
          </div>

          {canManage && <ManageEvent event={ev} onSaved={replaceEvent} />}

          <div className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-paper2 shadow-[5px_5px_0_0_var(--hard)]">
            <div className="border-b-2 border-ink bg-card px-4 py-2.5">
              <p className="label-mono text-violet">
                📍 {ev.venueExact ? "exact venue pin" : "approximate area pin"}
              </p>
            </div>
            <div className="h-[230px]">
              <EventMap events={[ev]} interactive={false} fit />
            </div>
            <p className="border-t-2 border-ink bg-card px-4 py-2 text-[11px] text-inksoft">
              {ev.venueExact
                ? "The organiser placed this pin on the venue address."
                : "This is the neighbourhood, not the exact door. Confirm the address in the group chat."}
            </p>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="btn w-full justify-center rounded-none border-0 border-t-2 border-ink bg-lime px-4 py-2 text-xs"
            >
              🧭 Share this location on Google Maps ↗
            </a>
          </div>
        </div>
      </div>

      {termsOpen && ev.terms && (
        <TermsModal terms={ev.terms} eventTitle={ev.title} onClose={() => setTermsOpen(false)} />
      )}

      {/* ---------- similar ---------- */}
      {similar.length > 0 && (
        <section className="mt-14">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display text-3xl font-extrabold">
              <Link to={`/events-in/${citySlug(ev.city)}`} className="hover:text-hot">
                More in <span className="text-hot">{ev.city}</span>
              </Link>
            </h2>
            <Link to="/map" className="btn bg-card text-sm">
              Open the map →
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((s, i) => (
              <Reveal key={s.id} delay={i * 0.08}>
                <Tilt>
                  <EventCard event={s} />
                </Tilt>
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
