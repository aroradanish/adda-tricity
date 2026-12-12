import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Reveal, SectionHead } from "../components/ui";

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: "How do I create an event?",
    a: (
      <>
        Sign in, tap <b>＋ Create event</b>, fill in the title, date, venue and a one-line
        description. Drop the pin on the map where the venue actually is, hit publish, and it's live
        on the Tricity board immediately. You can edit or cancel it later from the event page.
      </>
    ),
  },
  {
    q: "How do I register for an event?",
    a: (
      <>
        Open any event and press <b>Register</b>. You need an account so the organiser knows who's
        coming and the group chat stays limited to registered people. Free events cost nothing to
        join.
      </>
    ),
  },
  {
    q: "What does the ✓ next to an organiser's name mean?",
    a: (
      <>
        It means an adda moderator reviewed that person's ID and contact details. Nobody is verified
        automatically, and the badge can't be bought — boosting an event buys placement, never
        trust. See <Link to="/safety" className="font-bold text-violet underline">Safety &amp; trust</Link>.
      </>
    ),
  },
  {
    q: "Can I edit or cancel my event?",
    a: (
      <>
        Yes. If you're the organiser, the event page shows <b>Manage event</b>: edit the details,
        change capacity, cancel with a reason, or mark it completed. Cancelling notifies everyone
        registered.
      </>
    ),
  },
  {
    q: "How accurate is the map pin?",
    a: (
      <>
        The pin is exactly where the organiser placed it. If they marked the location as
        "approximate", the event page says so and you should confirm the exact address with them in
        the group chat before travelling. We never claim a pin is a verified venue unless the
        organiser placed it on the address.
      </>
    ),
  },
  {
    q: "Someone made me uncomfortable at an event. What do I do?",
    a: (
      <>
        If you're in immediate danger, call <b>112</b> first. Then file a confidential report from{" "}
        <Link to="/safety" className="font-bold text-violet underline">Safety &amp; trust</Link> — you
        can hide your name from the organiser while still giving moderators a way to follow up.
        You can also report a specific chat message from inside the event chat.
      </>
    ),
  },
  {
    q: "What does a boost cost, and what does it buy?",
    a: (
      <>
        ₹49 for 24 hours or ₹149 for 7 days. A boosted plan appears in the Featured row and is
        labelled as featured. Pricing, ticketing fees and organiser plans are listed on the{" "}
        <Link to="/promote" className="font-bold text-violet underline">Promote page</Link>.
      </>
    ),
  },
  {
    q: "Can I pay for a boost right now?",
    a: (
      <>
        Not yet. No payment gateway is connected, so nothing can be bought and nothing is charged.
        Boost booking opens when payments go live.
      </>
    ),
  },
  {
    q: "Are the “online now” counts real?",
    a: (
      <>
        The homepage stats come from the database: real events, real registrations, real featured
        plans. We removed the simulated crowd numbers. Route previews on the map are illustrative
        suggested routes, not live GPS tracking of anyone.
      </>
    ),
  },
  {
    q: "How do I delete my data?",
    a: (
      <>
        Write to <a className="font-bold text-violet underline" href="mailto:support@adda.in">support@adda.in</a>{" "}
        from the email on your account and we'll delete your profile, registrations and chat
        messages. Reports you filed are retained only as long as needed for a safety case.
      </>
    ),
  },
  {
    q: "Who runs adda?",
    a: (
      <>
        A small team in the Tricity. We're in an early pilot: some things are still manual, and we
        read every piece of feedback. Reach us any time from the{" "}
        <Link to="/feedback" className="font-bold text-violet underline">feedback page</Link>.
      </>
    ),
  },
];

const GLOSSARY = [
  ["Drop a plan", "Create an event"],
  ["The weekend board", "Discover upcoming events"],
  ["What's the scene?", "What are you organising?"],
  ["I'm in", "Register for this event"],
  ["Live map", "Event map"],
  ["Eat-out", "Restaurants and food spots"],
  ["Promote", "Promote your event"],
];

export default function Help() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-[1000px] px-4 pt-8 sm:px-6">
      <span className="sticker -rotate-2 bg-lime">❓ help centre</span>
      <h1 className="mt-4 font-display text-5xl leading-[0.9] font-extrabold sm:text-6xl">
        Questions, <span className="text-violet">answered</span>
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-inksoft">
        How adda works, what the badges mean, and how to get a human when something goes wrong.
      </p>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        {[
          { e: "🪧", t: "Create an event", d: "Title, venue pin, date. Live in a minute.", to: "/create" },
          { e: "🛡️", t: "Safety & trust", d: "Reports, verification and privacy.", to: "/safety" },
          { e: "💬", t: "Send feedback", d: "We read every note that comes in.", to: "/feedback" },
        ].map((c) => (
          <Link
            key={c.t}
            to={c.to}
            className="rounded-[20px] border-[2.5px] border-ink bg-card p-4 transition hover:-translate-y-1"
            style={{ boxShadow: "4px 4px 0 var(--hard)" }}
          >
            <span className="text-2xl">{c.e}</span>
            <p className="mt-1 font-display text-lg font-extrabold">{c.t}</p>
            <p className="text-sm text-inksoft">{c.d}</p>
          </Link>
        ))}
      </div>

      <section className="mt-12">
        <SectionHead
          kicker="faqs"
          title={<span className="text-3xl sm:text-4xl">Frequently asked</span>}
          sub="Tap a question to expand it."
        />
        <div className="divide-y-2 divide-ink/15 overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card">
          {FAQS.map((f, i) => (
            <div key={f.q}>
              <button
                className="flex w-full items-center gap-3 px-5 py-4 text-left"
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
              >
                <span className="flex-1 font-display text-lg font-extrabold leading-snug">{f.q}</span>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-paper text-sm">
                  {open === i ? "−" : "+"}
                </span>
              </button>
              {open === i && (
                <div className="px-5 pb-4 text-sm leading-relaxed text-inksoft">{f.a}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 grid gap-6 md:grid-cols-[1fr_1fr]">
        <Reveal>
          <div className="h-full rounded-[24px] border-[2.5px] border-ink bg-paper2 p-5">
            <p className="label-mono text-violet">adda lingo, translated</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold">What the words mean</h2>
            <p className="mt-1 text-sm text-inksoft">
              We like the slang. We also want first-time visitors to know what a button does.
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {GLOSSARY.map(([slang, plain]) => (
                <li key={slang} className="flex flex-wrap items-baseline gap-2">
                  <span className="font-bold">“{slang}”</span>
                  <span className="text-inksoft">→ {plain}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        <Reveal delay={0.05}>
          <div className="flex h-full flex-col justify-between rounded-[24px] border-[2.5px] border-ink bg-card p-5">
            <div>
              <p className="label-mono text-violet">contact support</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold">Still stuck?</h2>
              <p className="mt-1 text-sm text-inksoft">
                Email us and include the event link plus what you expected to happen. Safety issues
                go to the same inbox and are triaged first.
              </p>
              <div className="mt-3 space-y-2 text-sm">
                <p>
                  ✉️{" "}
                  <a className="font-bold text-violet underline" href="mailto:support@adda.in">
                    support@adda.in
                  </a>
                </p>
                <p>
                  🛡️{" "}
                  <a className="font-bold text-violet underline" href="mailto:safety@adda.in">
                    safety@adda.in
                  </a>{" "}
                  <span className="text-inksoft">— harassment, threats, safety</span>
                </p>
                <p className="text-inksoft">
                  🕒 Replies usually within two working days. This is not an emergency line — call{" "}
                  <b className="text-ink">112</b> if someone is in danger.
                </p>
              </div>
            </div>
            <Link to="/feedback" className="btn mt-4 bg-lime">
              Send feedback instead →
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
