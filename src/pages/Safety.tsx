import { motion } from "framer-motion";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { SAFETY_ITEMS, fmtDate } from "../data";
import { useApp } from "../store";
import { Reveal, SectionHead } from "../components/ui";

const CATEGORIES = [
  { id: "harassment", label: "Harassment or unsafe behaviour", emoji: "🛑" },
  { id: "safety", label: "Venue or crowd safety", emoji: "⚠️" },
  { id: "theft", label: "Theft or lost belongings", emoji: "🎒" },
  { id: "medical", label: "Medical emergency", emoji: "🚑" },
  { id: "crowd", label: "Overcrowding / no exit", emoji: "🚪" },
  { id: "other", label: "Something else", emoji: "💬" },
];

const SEVERITY = [
  { id: "low", label: "Low — no one in immediate danger" },
  { id: "medium", label: "Medium — needs attention soon" },
  { id: "high", label: "High — someone may be at risk now" },
];

export default function Safety() {
  const { events, user, joined, mode, signIn, pushToast } = useApp();
  const [eventId, setEventId] = useState("");
  const [category, setCategory] = useState("harassment");
  const [severity, setSeverity] = useState("medium");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const upcoming = useMemo(
    () =>
      [...events]
        .filter((e) => e.status !== "cancelled")
        .sort((a, b) => {
          const mine = Number(joined.includes(b.id)) - Number(joined.includes(a.id));
          return mine || new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
        })
        .slice(0, 40),
    [events, joined],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      pushToast({ emoji: "🔐", title: "Sign in to file a report", sub: "It stays confidential either way", color: "#2FE6E6" });
      signIn("/safety");
      return;
    }
    if (message.trim().length < 10) {
      pushToast({ emoji: "✍️", title: "Add a bit more detail", sub: "At least 10 characters", color: "#FFC53D" });
      return;
    }
    if (!eventId) {
      pushToast({ emoji: "📍", title: "Pick the event", sub: "Reports are attached to a plan so organisers can act", color: "#FFC53D" });
      return;
    }
    setBusy(true);
    const res = await api<{ ok: boolean }>("/api/incidents", {
      method: "POST",
      body: { eventId, category, severity, message: message.trim(), contact: contact.trim(), anonymous },
    });
    setBusy(false);
    if (res.status === 201) {
      setSent(true);
      setMessage("");
      setContact("");
      pushToast({
        emoji: "🛡️",
        title: "Report filed confidentially",
        sub: "The organiser sees it without your name unless you chose otherwise",
        color: "#2FE6E6",
      });
      window.setTimeout(() => setSent(false), 5000);
    } else {
      pushToast({ emoji: "😵", title: "Couldn't file that", sub: res.error || "Try again", color: "#FF2E86" });
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-6">
      <span className="sticker -rotate-2 bg-cyan">🛡️ adda. SAFE · safety &amp; trust</span>
      <h1 className="mt-4 font-display text-5xl leading-[0.9] font-extrabold sm:text-6xl">
        Every event.
        <br />
        Every attendee. <span className="tone-cyan">Safer</span> together.
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-inksoft">
        adda connects people who then meet in real places, so trust has to be visible and problems
        have to be easy to report. This page explains what we check, what you can report, and what
        happens after you do.
      </p>

      {/* ---------- emergency ---------- */}
      <section className="mt-8 overflow-hidden rounded-[26px] border-[3px] border-ink bg-slab p-6 text-chalk shadow-[9px_9px_0_0_var(--hard)] sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="sticker bg-hot on-bright">In danger right now?</span>
          <span className="font-mono text-xs text-chalk/70">this works without internet data</span>
        </div>
        <div className="mt-5 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <h2 className="font-display text-3xl font-extrabold sm:text-4xl">
              Call 112 first — then tell the organiser
            </h2>
            <p className="mt-2 max-w-xl text-sm text-chalk/80">
              112 is India's national emergency number (police, fire, ambulance). adda does not
              dispatch help and no one is monitoring this website in real time, so an alert filed
              here is not a substitute for calling. Filing a report here tells the organiser and the
              adda moderation team what happened, so the same person can be removed from the
              platform.
            </p>
          </div>
          <a
            href="tel:112"
            className="btn btn-lg on-bright bg-hot px-8 py-6 text-lg"
            style={{ boxShadow: "6px 6px 0 0 #FFC53D" }}
          >
            📞 Call 112
          </a>
        </div>
      </section>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        {/* ---------- report form ---------- */}
        <section>
          <SectionHead
            kicker="🛡️ report an incident"
            title={<span className="text-4xl sm:text-5xl">Tell us what happened</span>}
            sub="Confidential by default. The organiser sees the report; your name is hidden unless you untick the box."
          />
          <form
            onSubmit={submit}
            className="space-y-4 rounded-[24px] border-[2.5px] border-ink bg-card p-5 shadow-[6px_6px_0_0_var(--hard)] sm:p-6"
          >
            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="inc-event">
                Which event was this?
              </label>
              <select
                id="inc-event"
                className="input"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                required
              >
                <option value="">Choose the plan…</option>
                {upcoming.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} — {fmtDate(e.startsAt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-1.5 text-sm font-bold">What kind of incident?</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`btn px-3 py-1.5 text-xs ${category === c.id ? "bg-cyan text-ink" : "bg-paper"}`}
                  >
                    {c.emoji} {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="inc-sev">
                How urgent is it?
              </label>
              <select id="inc-sev" className="input" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                {SEVERITY.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="inc-msg">
                What happened?
              </label>
              <textarea
                id="inc-msg"
                className="input min-h-28 resize-y"
                placeholder="Time, place inside the venue, who was involved, who else saw it…"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={800}
                required
              />
              <p className="mt-1 text-right font-mono text-[10px] text-inksoft">{message.length}/800</p>
            </div>

            <label className="flex items-start gap-3 rounded-xl border-2 border-ink bg-paper px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="mt-1 h-4 w-4"
              />
              <span>
                <b>Keep my name hidden</b> from the organiser. adda moderators can still contact you
                if you leave a way to reach you.
              </span>
            </label>

            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="inc-contact">
                Optional contact <span className="font-normal text-inksoft">(phone or email)</span>
              </label>
              <input
                id="inc-contact"
                className="input"
                placeholder="Only used to follow up on this report"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                maxLength={80}
              />
            </div>

            {sent && (
              <p className="rounded-xl border-2 border-ink bg-lime px-3 py-2 text-sm font-bold">
                ✓ Filed. If you're in danger right now, call 112.
              </p>
            )}

            <button type="submit" disabled={busy} className="btn btn-lg w-full bg-lime disabled:opacity-60">
              {busy ? "filing…" : user ? "File confidential report →" : "🔑 Sign in to file a report"}
            </button>
            <p className="font-mono text-[10px] text-inksoft">
              {mode === "local"
                ? "demo mode · this report stays in your browser"
                : "reports are visible to the organiser and adda moderators, never published publicly"}
            </p>
          </form>
        </section>

        {/* ---------- trust ---------- */}
        <div className="space-y-6">
          <Reveal>
            <div className="rounded-[24px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_var(--hard)]">
              <p className="label-mono text-violet">verified organisers</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold">What the ✓ actually means</h2>
              <ul className="mt-3 space-y-2 text-sm text-inksoft">
                <li>
                  <b className="text-ink">Nobody starts verified.</b> A new account is unverified
                  until a human reviews an ID and a way to reach them.
                </li>
                <li>
                  <b className="text-ink">Requests go to review.</b> Status moves through pending →
                  verified or rejected, and only adda moderators can approve.
                </li>
                <li>
                  <b className="text-ink">The badge is never sold.</b> Boosting a plan buys
                  placement, never trust.
                </li>
                <li>
                  <b className="text-ink">Approval can be withdrawn</b> if a verified organiser
                  breaks the rules.
                </li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/dashboard#verify" className="btn bg-cyan text-sm">
                  Request verification
                </Link>
                <Link to="/help" className="btn bg-paper text-sm">
                  How review works
                </Link>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.05}>
            <div className="rounded-[24px] border-[2.5px] border-ink bg-paper2 p-5">
              <p className="label-mono text-violet">before you publish</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold">The safety checklist</h2>
              <p className="mt-1 text-sm text-inksoft">
                Every plan asks the organiser to confirm these. The answers are shown on the event
                page, so attendees can see what's been checked.
              </p>
              <ul className="mt-3 space-y-2">
                {SAFETY_ITEMS.map((item) => (
                  <li key={item.key} className="flex gap-2 text-sm">
                    <span className="mt-0.5 text-violet">▣</span>
                    <span>
                      <b>{item.label}</b>
                      <span className="block text-inksoft">{item.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="rounded-[24px] border-[2.5px] border-ink bg-card p-5">
              <p className="label-mono text-violet">privacy</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold">What's public, what isn't</h2>
              <ul className="mt-2 space-y-1.5 text-sm text-inksoft">
                <li>· Event details are public, including the organiser's display name.</li>
                <li>· Attendee lists are visible to the organiser only — not to other attendees.</li>
                <li>· Group chat is readable by people registered for that event.</li>
                <li>· Incident reports and contact details are never public.</li>
                <li>· We don't publish live GPS locations of attendees.</li>
              </ul>
              <p className="mt-3 text-xs text-inksoft">
                Want your data removed? File a report or write to{" "}
                <a className="font-bold text-violet underline" href="mailto:safety@adda.in">
                  safety@adda.in
                </a>
                .
              </p>
            </div>
          </Reveal>
        </div>
      </div>

      <section className="mt-14">
        <SectionHead
          kicker="🏁 after a report"
          title={<span className="text-3xl sm:text-4xl">What happens next</span>}
          align="center"
        />
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { n: "01", t: "Immediate", d: "If there's a risk to life, call 112. Nothing on this site is monitored 24×7." },
            { n: "02", t: "Organiser review", d: "The organiser sees the report in their dashboard and can remove the person from the plan." },
            { n: "03", t: "Adda moderation", d: "Moderators triage every report, can suspend accounts and can withdraw verification." },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 0.06}>
              <div className="h-full rounded-[22px] border-[2.5px] border-ink bg-card p-5">
                <span className="font-display text-3xl font-extrabold text-violet">{s.n}</span>
                <p className="mt-1 font-display text-xl font-extrabold">{s.t}</p>
                <p className="mt-1 text-sm text-inksoft">{s.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <motion.p
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        className="mt-12 rounded-2xl border-2 border-dashed border-ink/40 bg-card p-4 text-center text-xs text-inksoft"
      >
        adda SAFE is a reporting and coordination layer built by a small local team — it is not an
        emergency service, security agency or professional safety certification.
      </motion.p>
    </div>
  );
}
