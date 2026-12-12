import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { fmtDate, PACKAGES, type AppEvent } from "../data";
import { useApp } from "../store";
import { Avatar, Reveal, SectionHead } from "../components/ui";

interface Participant {
  sub: string;
  name: string;
  joined_at: string;
}

interface Notice {
  id: string;
  event_id: string;
  event_title?: string | null;
  kind: string;
  message: string;
  created_at: string;
}

interface HostIncident {
  id: string;
  event_id: string;
  category: string;
  severity: string;
  message: string;
  status: string;
  created_at: string;
}

interface EventMetric {
  views: number;
  clicks: number;
  register_clicks: number;
  ig_reach: number | null;
}

interface DashData {
  hosted: AppEvent[];
  participants: Record<string, Participant[]>;
  joined: AppEvent[];
  joinedAt: Record<string, string>;
  verification: { status: string; role: string };
  emailUpdates?: boolean;
  notifications: Notice[];
  incidents: HostIncident[];
  metrics?: Record<string, EventMetric>;
}

const AVATAR_COLORS = ["#6C2BFF", "#FF4FD8", "#2FE6E6", "#FF7A1A", "#FF2E86", "#FFC53D"];

/* what an organiser usually has to tell people at short notice */
const MAIL_KINDS = [
  { value: "location", label: "📍 location details" },
  { value: "time", label: "🕒 new time" },
  { value: "venue", label: "📍 venue change" },
  { value: "price", label: "💰 price or payment" },
  { value: "reminder", label: "🔔 reminder" },
  { value: "safety", label: "🛡 safety note" },
  { value: "info", label: "ℹ️ general update" },
];

const n = (v: number) => v.toLocaleString("en-IN");

const initials = (name: string) =>
  name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "A";

/** D1 stores "YYYY-MM-DD HH:MM:SS" in UTC — label it as a friendly local time. */
const when = (stamp: string) => {
  const d = new Date(stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

const relative = (stamp: string) => {
  const d = new Date(stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z");
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
};

export default function Dashboard() {
  const { mode, user, events, signIn, pushToast, saved } = useApp();
  const [data, setData] = useState<DashData | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [verificationNote, setVerificationNote] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [igEdits, setIgEdits] = useState<Record<string, string>>({});
  const [savingIg, setSavingIg] = useState<string | null>(null);
  const [mail, setMail] = useState<
    Record<string, { kind: string; subject: string; message: string }>
  >({});
  const [mailNote, setMailNote] = useState<Record<string, string>>({});
  const [sendingMail, setSendingMail] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState(false);
  const locked = mode === "server" && !user;

  /* server: one private fetch for everything on this page */
  useEffect(() => {
    if (mode !== "server" || !user) return;
    let dead = false;
    void api<DashData>("/api/dashboard").then((res) => {
      if (dead) return;
      if (res.status === 200 && res.data) setData(res.data);
      setLoading(false);
    });
    return () => {
      dead = true;
    };
  }, [mode, user]);

  /* deep links from the account menu: #bookings, #saved, #verify. The sections
     only exist after the private fetch lands, so keep looking for a moment. */
  useEffect(() => {
    const anchor = window.location.hash.replace("#", "");
    if (!anchor) return;
    let tries = 0;
    let jumps = 0;
    /* scroll twice over a second: the router resets the page to the top on the
       first paint, which would otherwise cancel a single jump */
    const t = window.setInterval(() => {
      const el = document.getElementById(anchor);
      if (el) {
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: "auto" });
        if (++jumps >= 8) window.clearInterval(t);
      } else if (++tries > 40) {
        window.clearInterval(t);
      }
    }, 120);
    return () => window.clearInterval(t);
  }, []);

  /* local demo mode: derive it from the in-memory board */
  const localData = useMemo<DashData | null>(() => {
    if (mode !== "local") return null;
    const hosted = events.filter((e) => e.owned);
    const participants: Record<string, Participant[]> = {};
    for (const e of hosted) {
      participants[e.id] = e.going.map((name, i) => ({
        sub: `local-${i}`,
        name,
        joined_at: new Date().toISOString(),
      }));
    }
    return {
      hosted,
      participants,
      joined: events.filter((e) => e.going.includes("You") && !e.owned),
      joinedAt: {},
      verification: { status: "none", role: "user" },
      notifications: [],
      incidents: [],
      metrics: {},
    };
  }, [mode, events]);

  const requestVerification = async () => {
    if (verificationNote.trim().length < 20) {
      pushToast({ emoji: "✍️", title: "Add a bit more detail", sub: "How you organise + where we can check you", color: "#FFC53D" });
      return;
    }
    setRequesting(true);
    const res = await api<{ ok: boolean }>("/api/verify/request", { method: "POST", body: { message: verificationNote.trim() } });
    setRequesting(false);
    if (res.status === 201) {
      pushToast({ emoji: "✅", title: "Verification requested", sub: "A moderator will review it", color: "#2FE6E6" });
      setVerificationNote("");
      setData((d) => (d ? { ...d, verification: { ...d.verification, status: "pending" } } : d));
    } else {
      pushToast({ emoji: "😵", title: "Couldn't send that", sub: res.error || "Try again", color: "#FF2E86" });
    }
  };

  /* Instagram reach is self-reported: the organiser reads it in their insights. */
  const saveReach = async (eventId: string) => {
    const raw = (igEdits[eventId] ?? "").trim();
    const value = Math.trunc(Number(raw));
    if (!raw || !Number.isFinite(value) || value < 0) {
      pushToast({
        emoji: "✍️",
        title: "Enter the reach first",
        sub: "Use the number from your Instagram insights",
        color: "#FFC53D",
      });
      return;
    }
    setSavingIg(eventId);
    const res = await api<{ ig_reach: number }>(`/api/events/${eventId}/ig-reach`, {
      method: "POST",
      body: { reach: value },
    });
    setSavingIg(null);
    if (res.status === 200 && res.data) {
      setData((d) =>
        d
          ? {
              ...d,
              metrics: {
                ...d.metrics,
                [eventId]: {
                  views: d.metrics?.[eventId]?.views ?? 0,
                  clicks: d.metrics?.[eventId]?.clicks ?? 0,
                  register_clicks: d.metrics?.[eventId]?.register_clicks ?? 0,
                  ig_reach: res.data!.ig_reach,
                },
              },
            }
          : d,
      );
      setIgEdits((e) => {
        const next = { ...e };
        delete next[eventId];
        return next;
      });
      pushToast({
        emoji: "📸",
        title: "Instagram reach saved",
        sub: "It shows in your report now",
        color: "#2FE6E6",
      });
    } else {
      pushToast({ emoji: "😵", title: "Couldn't save that", sub: res.error || "Try again", color: "#FF2E86" });
    }
  };

  /* organiser → attendee email. The server holds the addresses, so the reply
     only carries counts: nobody here ever sees an email list. */
  const sendMail = async (eventId: string) => {
    const draft = mail[eventId];
    const subject = (draft?.subject ?? "").trim();
    const message = (draft?.message ?? "").trim();
    if (subject.length < 4 || message.length < 10) {
      setMailNote((m) => ({
        ...m,
        [eventId]: "Add a subject (4+ letters) and a message (10+ letters).",
      }));
      return;
    }
    setSendingMail(eventId);
    const res = await api<{ sent: number; skipped: number; total: number }>(
      `/api/events/${eventId}/notify-email`,
      { method: "POST", body: { kind: draft?.kind ?? "info", subject, message } },
    );
    setSendingMail(null);
    if (res.status === 201 && res.data) {
      const d = res.data;
      setMailNote((m) => ({
        ...m,
        [eventId]: `Sent to ${d.sent} ${d.sent === 1 ? "person" : "people"}${
          d.skipped ? ` · ${d.skipped} could not be reached` : ""
        }.`,
      }));
      setMail((m) => ({
        ...m,
        [eventId]: { kind: draft?.kind ?? "info", subject: "", message: "" },
      }));
      pushToast({
        emoji: "📨",
        title: "Email sent",
        sub: `${d.sent} ${d.sent === 1 ? "attendee was" : "attendees were"} told`,
        color: "#2FE6E6",
      });
    } else {
      setMailNote((m) => ({ ...m, [eventId]: res.error || "Could not send the email" }));
    }
  };

  const toggleEmailUpdates = async () => {
    const on = !(data?.emailUpdates ?? true);
    setSavingPref(true);
    const res = await api<{ emailUpdates: boolean }>("/api/me/email-pref", {
      method: "POST",
      body: { updates: on },
    });
    setSavingPref(false);
    if (res.status === 200 && res.data) {
      setData((d) => (d ? { ...d, emailUpdates: res.data!.emailUpdates } : d));
      pushToast({
        emoji: "✉️",
        title: on ? "Plan emails on" : "Plan emails off",
        sub: on ? "Organisers can email you updates" : "Organisers can't email you now",
        color: "#FFC53D",
      });
    } else {
      pushToast({ emoji: "😵", title: "Couldn't save that", sub: res.error || "Try again", color: "#FF2E86" });
    }
  };

  const view = mode === "local" ? localData : data;

  const savedEvents = useMemo(() => events.filter((e) => saved.includes(e.id)), [events, saved]);

  const stats = useMemo(() => {
    const hosted = view?.hosted ?? [];
    const people = hosted.reduce((n, e) => n + (view?.participants[e.id]?.length ?? e.attendees), 0);
    const next = hosted.find((e) => new Date(e.startsAt).getTime() > Date.now());
    return { plans: hosted.length, people, joined: view?.joined.length ?? 0, next };
  }, [view]);

  if (mode === "loading") {
    return (
      <div className="mx-auto grid min-h-[60vh] max-w-[1280px] place-items-center px-4">
        <p className="label-mono animate-pulse text-inksoft">pulling your board…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-8 sm:px-6">
      <span className="sticker -rotate-2 bg-cyan">📊 your dashboard</span>
      <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
        The plans <span className="text-violet">you run</span>
      </h1>
      <p className="mt-2 max-w-xl text-inksoft">
        Everything you host and everything you've registered for, private to your account. Attendee
        lists are visible to the organiser only — registering for someone else's event never exposes
        their guest list.
      </p>

      {locked ? (
        <div className="relative mt-8 overflow-hidden rounded-[26px] border-[3px] border-ink bg-card p-10 text-center shadow-[9px_9px_0_0_var(--hard)]">
          <div className="pointer-events-none absolute inset-0 dotgrid opacity-40" />
          <motion.span
            className="anim-float relative mx-auto grid h-20 w-20 place-items-center rounded-[22px] border-[3px] border-ink bg-sun text-4xl"
            style={{ ["--tilt" as string]: "-6deg" }}
          >
            🔒
          </motion.span>
          <p className="relative mt-5 font-display text-3xl font-extrabold">Your dashboard is private</p>
          <p className="relative mx-auto mt-2 max-w-md text-inksoft">
            Sign in to see the plans you host, the people joining them, and everything you've signed up for.
          </p>
          <button className="btn btn-lg relative mt-6 bg-lime" onClick={() => signIn("/dashboard")}>
            🔑 Sign in to open it
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {/* -------- stats -------- */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { l: "plans you host", v: stats.plans, c: "#CBFF3D" },
              { l: "people coming", v: stats.people, c: "#FF4FD8" },
              { l: "plans you joined", v: stats.joined, c: "#2FE6E6" },
              {
                l: "next up",
                v: stats.next ? fmtDate(stats.next.startsAt).split(" · ")[0]! : "—",
                c: "#FFC53D",
              },
            ].map((s) => (
              <div
                key={s.l}
                className="rounded-2xl border-2 border-ink bg-card px-4 py-3"
                style={{ boxShadow: `4px 4px 0 ${s.c}` }}
              >
                <p className="font-display text-2xl font-extrabold">{s.v}</p>
                <p className="label-mono text-inksoft">{s.l}</p>
              </div>
            ))}
          </div>

          {/* -------- performance reports -------- */}
          <section id="performance" className="scroll-mt-20">
            <SectionHead
              kicker="📈 performance"
              title={
                <>
                  How your plans <span className="text-cyan">reach people</span>
                </>
              }
              sub="Counted on adda: page views, card clicks and registration clicks. Instagram reach is the number you record from your Instagram insights. Promotion duration comes from the boost on each plan."
            />

            {mode !== "server" ? (
              <p className="rounded-[22px] border-2 border-dashed border-ink/50 bg-card p-6 text-center text-sm text-inksoft">
                Performance reports read live tracking, so they need the backend. Demo mode has no tracking.
              </p>
            ) : !view || view.hosted.length === 0 ? (
              <p className="rounded-[22px] border-2 border-dashed border-ink/50 bg-card p-6 text-center text-sm text-inksoft">
                Publish a plan and its numbers start here.
              </p>
            ) : (
              <div className="space-y-3">
                {view.hosted.map((e) => {
                  const m: EventMetric | undefined = view.metrics?.[e.id];
                  const pkg = e.promotion ? PACKAGES.find((p) => p.tier === e.promotion!.tier) : null;
                  const boost = e.promotion
                    ? (pkg?.name ?? `${e.promotion.tier} boost`)
                    : "Not boosted";
                  return (
                    <div
                      key={e.id}
                      className="min-w-0 rounded-[22px] border-[2.5px] border-ink bg-card p-4"
                      style={{ boxShadow: "5px 5px 0 var(--hard)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/events/${e.id}`}
                          className="min-w-0 truncate font-display text-lg font-extrabold hover:text-violet"
                        >
                          {e.title}
                        </Link>
                        {e.promotion ? (
                          <span className="sticker bg-lime text-[10px] on-bright">✦ {boost}</span>
                        ) : (
                          <span className="font-mono text-[10px] text-inksoft">{boost}</span>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                        {[
                          { l: "views", v: n(m?.views ?? 0) },
                          { l: "clicks", v: n(m?.clicks ?? 0) },
                          { l: "registration clicks", v: n(m?.register_clicks ?? 0) },
                        ].map((s) => (
                          <div key={s.l} className="min-w-0 rounded-xl border-2 border-ink/15 bg-paper px-3 py-2">
                            <p className="font-display text-2xl font-extrabold">{s.v}</p>
                            <p className="label-mono text-inksoft">{s.l}</p>
                          </div>
                        ))}

                        <div className="min-w-0 rounded-xl border-2 border-ink/15 bg-paper px-3 py-2">
                          <p className="font-display text-2xl font-extrabold">
                            {m?.ig_reach != null ? n(m.ig_reach) : "—"}
                          </p>
                          <p className="label-mono text-inksoft">Instagram reach</p>
                          <div className="mt-1 flex gap-1">
                            <input
                              className="input h-8 min-w-0 flex-1 px-2 py-1 text-xs"
                              inputMode="numeric"
                              aria-label={`Instagram reach for ${e.title}`}
                              placeholder="from insights"
                              value={igEdits[e.id] ?? ""}
                              onChange={(ev) => setIgEdits((d) => ({ ...d, [e.id]: ev.target.value }))}
                            />
                            <button
                              type="button"
                              className="btn bg-cyan px-2 py-1 text-[11px]"
                              disabled={savingIg === e.id}
                              onClick={() => void saveReach(e.id)}
                            >
                              {savingIg === e.id ? "…" : "save"}
                            </button>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-xl border-2 border-ink/15 bg-paper px-3 py-2">
                          <p className="font-display text-2xl font-extrabold">
                            {e.promotion ? `${e.promotion.daysLeft}d` : "—"}
                          </p>
                          <p className="label-mono text-inksoft">boost left</p>
                          <p className="mt-1 font-mono text-[9px] text-inksoft">
                            {pkg ? `${pkg.days}-day plan` : e.promotion ? "custom plan" : "boost it from /promote"}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* -------- announcements + open reports -------- */}
          {((view?.notifications ?? []).length > 0 || (view?.incidents ?? []).length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {(view?.notifications ?? []).length > 0 && (
                <div className="rounded-[22px] border-[2.5px] border-ink bg-card p-4">
                  <p className="label-mono text-violet">🔔 announcements</p>
                  <ul className="mt-2 space-y-2">
                    {(view?.notifications ?? []).slice(0, 5).map((n) => (
                      <li key={n.id} className="rounded-xl border-2 border-ink/20 bg-paper px-3 py-2 text-sm">
                        <b className="block text-xs uppercase tracking-wide text-inksoft">
                          {n.event_title ?? n.event_id} · {n.kind} · {relative(n.created_at)}
                        </b>
                        {n.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(view?.incidents ?? []).length > 0 && (
                <div className="rounded-[22px] border-[2.5px] border-ink bg-paper2 p-4">
                  <p className="label-mono text-hot">🛡 reports on your events</p>
                  <p className="mt-1 text-xs text-inksoft">
                    Confidential — shared with you and adda moderators only.
                  </p>
                  <ul className="mt-2 space-y-2">
                    {(view?.incidents ?? []).slice(0, 5).map((i) => (
                      <li key={i.id} className="rounded-xl border-2 border-ink/20 bg-card px-3 py-2 text-sm">
                        <b className="block text-xs uppercase tracking-wide text-inksoft">
                          {i.category} · {i.severity} · {i.status} · {relative(i.created_at)}
                        </b>
                        {i.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* -------- hosted plans + participants -------- */}
          <section>
            <SectionHead
              kicker="🪧 plans you host"
              title={
                <>
                  Your <span className="text-hot">plans</span> & who's coming
                </>
              }
              sub="Open an event to see its full details and everyone who registered."
            />

            {loading && mode === "server" ? (
              <p className="label-mono animate-pulse text-inksoft">loading your plans…</p>
            ) : view && view.hosted.length > 0 ? (
              <div className="space-y-4">
                {view.hosted.map((e, idx) => {
                  const people = view.participants[e.id] ?? [];
                  const open = openId === e.id;
                  const past = new Date(e.startsAt).getTime() < Date.now();
                  return (
                    <Reveal key={e.id} delay={Math.min(idx * 0.05, 0.3)}>
                      <div
                        className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card"
                        style={{ boxShadow: "5px 5px 0 var(--hard)" }}
                      >
                        {/* header row */}
                        <button
                          className="flex w-full items-center gap-4 p-4 text-left"
                          onClick={() => setOpenId(open ? null : e.id)}
                          aria-expanded={open}
                        >
                          <span
                            className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-ink text-2xl"
                            style={{
                              background: e.cover
                                ? undefined
                                : `linear-gradient(135deg, ${e.gradient[0]}, ${e.gradient[1]})`,
                            }}
                          >
                            {e.cover ? (
                              <img src={e.cover} alt="" className="h-full w-full object-cover" />
                            ) : (
                              e.emoji
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-lg font-extrabold leading-tight">{e.title}</span>
                              {e.promotion && (
                                <span className="label-mono rounded-full border-2 border-ink bg-lime px-2 py-0.5 text-[9px] font-bold">
                                  ✦ boosted
                                </span>
                              )}
                              <span
                                className={`label-mono rounded-full border-2 border-ink px-2 py-0.5 text-[9px] font-bold ${
                                  e.status === "cancelled"
                                    ? "bg-hot on-bright"
                                    : e.status === "completed" || past
                                      ? "bg-paper2 text-inksoft"
                                      : "bg-cyan"
                                }`}
                              >
                                {e.status === "cancelled"
                                  ? "cancelled"
                                  : e.status === "completed" || past
                                    ? "wrapped"
                                    : "upcoming"}
                              </span>
                              {!e.host.verified && (
                                <span className="label-mono rounded-full border-2 border-ink bg-paper px-2 py-0.5 text-[9px] font-bold">
                                  unverified organiser
                                </span>
                              )}
                            </span>
                            <span className="mt-1 block truncate font-mono text-xs text-inksoft">
                              🗓 {fmtDate(e.startsAt)} · 📍 {e.area}, {e.city} · {e.price === 0 ? "FREE" : `₹${e.price}`} ·{" "}
                              {e.attendees}/{e.capacity} going
                            </span>
                          </span>
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-paper text-sm">
                            {open ? "−" : "+"}
                          </span>
                        </button>

                        {/* details + participants */}
                        <AnimatePresence initial={false}>
                          {open && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                              className="overflow-hidden border-t-2 border-ink bg-paper"
                            >
                              <div className="space-y-4 p-4">
                                <div className="grid gap-3 sm:grid-cols-2">
                                  <div className="rounded-xl border-2 border-ink bg-card p-3">
                                    <p className="label-mono text-inksoft">the plan</p>
                                    <p className="mt-1 text-sm font-medium">{e.blurb}</p>
                                    <p className="mt-2 flex flex-wrap gap-1.5">
                                      {e.vibes.map((v) => (
                                        <span
                                          key={v}
                                          className="rounded-full border-2 border-ink bg-paper2 px-2 py-0.5 font-mono text-[10px]"
                                        >
                                          {v}
                                        </span>
                                      ))}
                                    </p>
                                  </div>
                                  <div className="rounded-xl border-2 border-ink bg-card p-3">
                                    <p className="label-mono text-inksoft">details</p>
                                    <ul className="mt-1 space-y-1 font-mono text-xs">
                                      <li>🗓 {fmtDate(e.startsAt)}</li>
                                      <li>
                                        📍 {e.area || e.city}, {e.city} ({e.lat.toFixed(3)}, {e.lng.toFixed(3)})
                                      </li>
                                      <li>
                                        🎟️ {e.price === 0 ? "free entry" : `₹${e.price} a head`} · cap {e.capacity}
                                      </li>
                                      <li>
                                        👥 {people.length || e.attendees} {people.length ? "listed below" : "total going"}
                                      </li>
                                    </ul>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      <Link to={`/events/${e.id}`} className="btn bg-lime px-3 py-1.5 text-xs">
                                        open event page →
                                      </Link>
                                      <Link to={`/events/${e.id}`} className="btn bg-card px-3 py-1.5 text-xs">
                                        edit / cancel
                                      </Link>
                                    </div>
                                  </div>
                                </div>

                                <div>
                                  <p className="label-mono pb-2 text-inksoft">
                                    participants · {people.length || e.attendees}
                                  </p>
                                  {people.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                      {people.map((p, i) => (
                                        <span
                                          key={p.sub + i}
                                          className="flex items-center gap-2 rounded-full border-2 border-ink bg-card px-2.5 py-1"
                                          title={`joined ${when(p.joined_at)}`}
                                        >
                                          <Avatar
                                            initials={initials(p.name)}
                                            color={AVATAR_COLORS[i % AVATAR_COLORS.length]!}
                                            size={22}
                                          />
                                          <span className="max-w-36 truncate text-xs font-bold">{p.name}</span>
                                          <span className="font-mono text-[10px] text-inksoft">
                                            {relative(p.joined_at)}
                                          </span>
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="rounded-xl border-2 border-dashed border-ink/40 bg-card px-3 py-3 text-sm text-inksoft">
                                      Nobody's in yet — share the plan link and names will land here live.
                                    </p>
                                  )}
                                </div>

                                {mode === "server" && (
                                  <div className="rounded-xl border-2 border-dashed border-ink/40 bg-paper2 p-3">
                                    <p className="label-mono text-inksoft">📣 email your attendees</p>
                                    <p className="mt-1 text-xs text-inksoft">
                                      A new gate, a new time, where to park — anything they must
                                      know. Only people with a confirmed email get it, and you
                                      never see their addresses.
                                    </p>
                                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                      <select
                                        className="input"
                                        aria-label={`Email type for ${e.title}`}
                                        value={mail[e.id]?.kind ?? "info"}
                                        onChange={(ev) =>
                                          setMail((m) => ({
                                            ...m,
                                            [e.id]: {
                                              kind: ev.target.value,
                                              subject: m[e.id]?.subject ?? "",
                                              message: m[e.id]?.message ?? "",
                                            },
                                          }))
                                        }
                                      >
                                        {MAIL_KINDS.map((k) => (
                                          <option key={k.value} value={k.value}>
                                            {k.label}
                                          </option>
                                        ))}
                                      </select>
                                      <input
                                        className="input"
                                        aria-label={`Email subject for ${e.title}`}
                                        placeholder="Subject — new meeting point"
                                        maxLength={80}
                                        value={mail[e.id]?.subject ?? ""}
                                        onChange={(ev) =>
                                          setMail((m) => ({
                                            ...m,
                                            [e.id]: {
                                              kind: m[e.id]?.kind ?? "info",
                                              subject: ev.target.value,
                                              message: m[e.id]?.message ?? "",
                                            },
                                          }))
                                        }
                                      />
                                    </div>
                                    <textarea
                                      className="input mt-2 min-h-20 resize-y"
                                      aria-label={`Email message for ${e.title}`}
                                      placeholder="Tell them what changed and what to do."
                                      maxLength={600}
                                      value={mail[e.id]?.message ?? ""}
                                      onChange={(ev) =>
                                        setMail((m) => ({
                                          ...m,
                                          [e.id]: {
                                            kind: m[e.id]?.kind ?? "info",
                                            subject: m[e.id]?.subject ?? "",
                                            message: ev.target.value,
                                          },
                                        }))
                                      }
                                    />
                                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                      <p className="max-w-[340px] text-[11px] text-inksoft">
                                        {mailNote[e.id] ??
                                          `Up to 6 emails a day for this plan. ${people.length || e.attendees} registered.`}
                                      </p>
                                      <button
                                        type="button"
                                        className="btn bg-cyan px-3 py-1.5 text-xs"
                                        disabled={sendingMail === e.id}
                                        onClick={() => void sendMail(e.id)}
                                      >
                                        {sendingMail === e.id ? "sending…" : "send email"}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[22px] border-2 border-dashed border-ink/50 bg-card p-8 text-center">
                <p className="font-display text-2xl font-extrabold">No plans dropped yet</p>
                <p className="mt-1 text-sm text-inksoft">Your dashboard fills up the moment you host something.</p>
                <Link to="/create" className="btn mt-4 bg-lime">
                  ＋ Drop your first plan
                </Link>
              </div>
            )}
          </section>

          {/* -------- organiser verification -------- */}
          <section id="verify">
            <SectionHead
              kicker="✅ verification"
              title={<>Get your organiser <span className="text-violet">badge</span></>}
              sub="Nobody is verified automatically. A moderator reviews an ID and a reachable contact before the ✓ appears on your events."
            />
            <div className="rounded-[22px] border-[2.5px] border-ink bg-card p-5" style={{ boxShadow: "5px 5px 0 var(--hard)" }}>
              {view?.verification.status === "verified" ? (
                <p className="text-sm">
                  <span className="sticker bg-lime">✓ verified organiser</span>{" "}
                  <span className="text-inksoft">Your badge shows on every event you host.</span>
                </p>
              ) : view?.verification.status === "pending" ? (
                <p className="text-sm">
                  <span className="sticker bg-sun">⏳ request under review</span>{" "}
                  <span className="text-inksoft">A moderator will get back to you. You'll see the badge once approved.</span>
                </p>
              ) : view?.verification.status === "rejected" ? (
                <p className="text-sm">
                  <span className="sticker bg-hot on-bright">✕ not approved</span>{" "}
                  <span className="text-inksoft">You can request again with more detail.</span>
                </p>
              ) : (
                <p className="text-sm text-inksoft">
                  You're unverified right now. Tell us how you organise (venues you've run, a public page,
                  an Instagram handle) and where we can check your ID.
                </p>
              )}
              {view?.verification.status === "none" || view?.verification.status === "rejected" ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    className="input min-h-24 resize-y"
                    placeholder="I've hosted 6 rooftop sessions in Sector 22, here's my Instagram…"
                    value={verificationNote}
                    onChange={(e) => setVerificationNote(e.target.value)}
                    maxLength={600}
                  />
                  <button className="btn bg-cyan" disabled={requesting} onClick={() => void requestVerification()}>
                    {requesting ? "sending…" : "Request verification"}
                  </button>
                </div>
              ) : null}
              {view?.verification.role === "admin" ? (
                <p className="mt-3 text-xs text-inksoft">
                  You're a moderator. Open the <Link to="/duck" className="font-bold text-violet underline">moderation console</Link>.
                </p>
              ) : null}
            </div>
          </section>

          {/* -------- plan emails: the attendee's own switch -------- */}
          {mode === "server" && (
            <section id="emails" className="scroll-mt-20">
              <SectionHead
                kicker="✉️ email settings"
                title={
                  <>
                    Plan <span className="text-violet">emails</span>
                  </>
                }
                sub="An organiser can email you when something about a plan you joined changes."
              />
              <div
                className="rounded-[22px] border-[2.5px] border-ink bg-card p-5"
                style={{ boxShadow: "5px 5px 0 var(--hard)" }}
              >
                <p className="text-sm">
                  <span className={`sticker ${data?.emailUpdates ? "bg-lime" : "bg-paper2"}`}>
                    {data?.emailUpdates ? "✉️ on" : "🔇 off"}
                  </span>{" "}
                  <span className="text-inksoft">
                    {data?.emailUpdates
                      ? "You get updates for the plans you joined."
                      : "Organisers can't email you right now."}
                  </span>
                </p>
                <p className="mt-2 text-xs text-inksoft">
                  Your address is never shown to an organiser. adda sends the email for them, and
                  only to people who registered.
                </p>
                <button
                  type="button"
                  className="btn mt-3 bg-cyan px-3 py-1.5 text-xs"
                  disabled={savingPref}
                  onClick={() => void toggleEmailUpdates()}
                >
                  {savingPref
                    ? "saving…"
                    : data?.emailUpdates
                      ? "turn plan emails off"
                      : "turn plan emails on"}
                </button>
              </div>
            </section>
          )}

          {/* -------- joined plans -------- */}
          <section id="bookings" className="scroll-mt-20">
            <SectionHead
              kicker="🎟️ plans you joined"
              title={
                <>
                  Where you're <span className="text-violet">pulling up</span>
                </>
              }
              sub="Events you're registered for. The guest list stays with the organiser."
            />
            {view && view.joined.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {view.joined.map((e) => (
                  <Link
                    key={e.id}
                    to={`/events/${e.id}`}
                    className="flex min-w-0 items-center gap-3 rounded-2xl border-2 border-ink bg-card p-3 transition hover:-translate-y-1"
                    style={{ boxShadow: "4px 4px 0 var(--hard)" }}
                  >
                    <span
                      className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-ink text-xl"
                      style={{
                        background: e.cover ? undefined : `linear-gradient(135deg, ${e.gradient[0]}, ${e.gradient[1]})`,
                      }}
                    >
                      {e.cover ? <img src={e.cover} alt="" className="h-full w-full object-cover" /> : e.emoji}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-bold leading-tight">{e.title}</span>
                      <span className="block truncate font-mono text-[11px] text-inksoft">
                        🗓 {fmtDate(e.startsAt)} · {e.host.name}
                        {view.joinedAt[e.id] ? ` · joined ${relative(view.joinedAt[e.id]!)}` : ""}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-[22px] border-2 border-dashed border-ink/50 bg-card p-6 text-center text-sm text-inksoft">
                Nothing yet — hit <b className="text-ink">Register →</b> on any event and it shows up here.
              </p>
            )}
          </section>

          {/* -------- saved plans -------- */}
          <section id="saved" className="scroll-mt-20">
            <SectionHead
              kicker="🔖 saved for later"
              title={
                <>
                  Your <span className="text-hot">shortlist</span>
                </>
              }
              sub="Plans you bookmarked. Saved in this browser, so they're waiting when you come back."
            />
            {savedEvents.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {savedEvents.map((e) => (
                  <Link
                    key={e.id}
                    to={`/events/${e.id}`}
                    className="flex min-w-0 items-center gap-3 rounded-2xl border-2 border-ink bg-card p-3 transition hover:-translate-y-1"
                    style={{ boxShadow: "4px 4px 0 var(--hard)" }}
                  >
                    <span
                      className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-ink text-xl"
                      style={{
                        background: e.cover
                          ? undefined
                          : `linear-gradient(135deg, ${e.gradient[0]}, ${e.gradient[1]})`,
                      }}
                    >
                      {e.cover ? <img src={e.cover} alt="" className="h-full w-full object-cover" /> : e.emoji}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-bold leading-tight">{e.title}</span>
                      <span className="block truncate font-mono text-[11px] text-inksoft">
                        🗓 {fmtDate(e.startsAt)} · {e.host.name}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-[22px] border-2 border-dashed border-ink/50 bg-card p-6 text-center text-sm text-inksoft">
                Nothing saved yet — open an event and hit <b className="text-ink">🔖 Save</b> to shortlist it.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}