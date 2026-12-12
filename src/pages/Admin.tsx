import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../store";
import { SectionHead } from "../components/ui";
import { ProfileMenu } from "../components/ProfileMenu";
import { uploadCover } from "../imageUpload";

interface Verification {
  id: string;
  user_sub: string;
  message: string;
  status: string;
  created_at: string;
  name?: string | null;
  email?: string | null;
}

interface Incident {
  id: string;
  event_id: string;
  event_title?: string | null;
  category: string;
  severity: string;
  message: string;
  status: string;
  created_at: string;
}

interface Note {
  id: string;
  name: string;
  rating: number;
  message: string;
  created_at: string;
}

interface Banner {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  cta_label: string;
  cta_url: string;
  image?: string | null;
  image_w?: number | null;
  image_h?: number | null;
  active: number;
  ends_at?: string | null;
  created_at: string;
}

interface Comment {
  id: number;
  event_id: string;
  event_title?: string | null;
  author_name: string;
  user_sub: string;
  body: string;
  created_at: string;
}

interface Organiser {
  sub: string;
  name: string;
  email?: string | null;
  verified_status?: string | null;
  plans: number;
  active_plans: number;
  attendees: number;
  last_plan_at?: string | null;
}

interface Plan {
  id: string;
  title: string;
  host_name: string;
  starts_at: string;
  attendees: number;
  capacity: number;
  status: string;
  views?: number;
  clicks?: number;
  register_clicks?: number;
}

interface RosterEntry {
  sub: string;
  name?: string | null;
  email?: string | null;
  joined_at: string;
}

interface Overview {
  verifications: Verification[];
  incidents: Incident[];
  feedback: Note[];
  banners?: Banner[];
  comments?: Comment[];
  organisers?: Organiser[];
  plans?: Plan[];
  stats: {
    events?: number;
    joins?: number;
    open_incidents?: number;
    pending_verifications?: number;
    accounts?: number;
    organisers?: number;
    plans_total?: number;
    plans_week?: number;
    joins_week?: number;
    verification_requests?: number;
    reports_total?: number;
    promotions_running?: number;
    views?: number;
    clicks?: number;
    register_clicks?: number;
    ig_reach?: number;
  };
}

const BANNER_KINDS = [
  { id: "sale", label: "🏷️ sale", color: "#FF2E86" },
  { id: "occasion", label: "🎉 occasion", color: "#FFC53D" },
  { id: "festival", label: "🪔 festival", color: "#6C2BFF" },
  { id: "notice", label: "📣 announcement", color: "#2FE6E6" },
];

const when = (stamp: string) => {
  const d = new Date(stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? stamp : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

const SEV_COLOR: Record<string, string> = { high: "#FF2E86", medium: "#FFC53D", low: "#2FE6E6" };
const n = (v: number) => v.toLocaleString("en-IN");

const TABS = ["dashboard", "reports", "verify", "comments", "organisers", "attendees", "feedback", "banners"] as const;
type Tab = (typeof TABS)[number];

const initialTab = (): Tab => {
  const t = new URLSearchParams(window.location.search).get("tab") as Tab;
  return TABS.includes(t) ? t : "dashboard";
};

function StatCard({ label, value, color, muted = false }: { label: string; value: ReactNode; color?: string; muted?: boolean }) {
  return (
    <div
      className={`min-w-0 rounded-2xl border-2 border-ink px-4 py-3 ${muted ? "bg-paper2" : "bg-card"}`}
      style={color ? { boxShadow: `4px 4px 0 ${color}` } : undefined}
    >
      <p className="font-display text-2xl font-extrabold">{value}</p>
      <p className="label-mono text-inksoft">{label}</p>
    </div>
  );
}

export default function Admin() {
  const { mode, bootError, user, signOut, pushToast } = useApp();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmFeedback, setConfirmFeedback] = useState<string | null>(null);
  const [confirmComment, setConfirmComment] = useState<number | null>(null);
  const [editOrganiser, setEditOrganiser] = useState<{ sub: string; name: string; verified: boolean } | null>(null);
  const [roster, setRoster] = useState<{ event: { id: string; title: string; host_name: string }; attendees: RosterEntry[] } | null>(null);
  const [code, setCode] = useState("");
  const [claimBusy, setClaimBusy] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState<string | null>(null);
  const [form, setForm] = useState({
    kind: "sale",
    title: "",
    subtitle: "",
    ctaLabel: "",
    ctaUrl: "/",
    endsAt: "",
    image: "",
    imageWidth: "",
    imageHeight: "",
  });

  const load = useCallback(async () => {
    const res = await api<Overview>("/api/admin/overview");
    if (res.status === 200 && res.data) {
      setData(res.data);
      setError("");
    } else {
      setError(res.error || `Couldn't load the console (${res.status})`);
    }
  }, []);

  useEffect(() => {
    if (mode === "server" && user) void load();
  }, [mode, user, load]);

  /* The code from an existing moderator turns this signed-in account into a
     moderator, whatever address or sign-in method it uses. */
  const claim = async () => {
    if (!code.trim() || claimBusy) return;
    setClaimBusy(true);
    const res = await api<{ ok: boolean }>("/api/admin/claim", {
      method: "POST",
      body: { code: code.trim() },
    });
    setClaimBusy(false);
    if (res.status === 200) {
      window.location.reload();
      return;
    }
    setError(res.error || `Could not use that code (${res.status})`);
  };

  const act = async (path: string, body: unknown, label: string): Promise<boolean> => {
    setBusy(true);
    const res = await api<{ ok: boolean }>(path, { method: "POST", body });
    setBusy(false);
    if (res.status === 200 || res.status === 201) {
      pushToast({ emoji: "✓", title: label, color: "#CBFF3D" });
      void load();
      return true;
    }
    pushToast({ emoji: "😵", title: "That didn't save", sub: res.error || "Try again", color: "#FF2E86" });
    return false;
  };

  const openRoster = async (p: Plan) => {
    setLoadingRoster(p.id);
    const res = await api<{ event: { id: string; title: string; host_name: string }; attendees: RosterEntry[] }>(
      "/api/admin/attendees",
      { method: "POST", body: { eventId: p.id } },
    );
    setLoadingRoster(null);
    if (res.status === 200 && res.data) {
      setRoster(res.data);
    } else {
      pushToast({ emoji: "😵", title: "Couldn't load that attendee list", sub: res.error || "Try again", color: "#FF2E86" });
    }
  };

  /* still booting: a slow start is not demo mode, so do not say it is */
  if (mode === "loading") {
    return (
      <div className="mx-auto grid min-h-[55vh] max-w-[900px] place-items-center px-4 sm:px-6">
        <p className="label-mono animate-pulse text-inksoft">loading the console…</p>
      </div>
    );
  }

  if (mode !== "server") {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-16 text-center sm:px-6">
        <p className="font-display text-3xl font-extrabold">Moderator console</p>
        <p className="mt-2 text-inksoft">The moderator console needs the live backend, which this demo mode isn't connected to.</p>
        {bootError && (
          <p className="mt-3 rounded-xl border-2 border-ink bg-sun/40 px-3 py-2 font-mono text-[11px]">
            first answer: {bootError}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button onClick={() => window.location.reload()} className="btn bg-lime">
            ↻ try again
          </button>
          {user && (
            <button onClick={signOut} className="btn bg-paper">
              ⎋ sign out
            </button>
          )}
          <Link to="/" className="btn bg-paper">Back to the feed</Link>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-16 text-center sm:px-6">
        <span className="text-5xl">🔒</span>
        <p className="mt-3 font-display text-3xl font-extrabold">Moderator console</p>
        <p className="mt-2 text-inksoft">Sign in with a moderator account to open the console.</p>
        <Link to="/admin/login" className="btn btn-lg mt-5 bg-lime">
          🔐 Moderator sign in
        </Link>
        <p className="mt-3 text-xs text-inksoft">
          Not a moderator? <Link to="/login?next=%2Fduck" className="font-bold text-violet hover:underline">use the normal sign-in</Link>.
        </p>
      </div>
    );
  }

  const isAdmin = user.role === "admin";
  const stats = data?.stats ?? {};
  const openReports = (data?.incidents ?? []).filter((i) => i.status !== "resolved");
  const pending = (data?.verifications ?? []).filter((v) => v.status === "pending");
  const board = (() => {
    const plans = data?.plans ?? [];
    const counts = { active: 0, cancelled: 0, completed: 0 };
    let seats = 0;
    let taken = 0;
    for (const p of plans) {
      if (p.status === "active") counts.active += 1;
      else if (p.status === "cancelled") counts.cancelled += 1;
      else if (p.status === "completed") counts.completed += 1;
      seats += p.capacity || 0;
      taken += p.attendees || 0;
    }
    const fill = seats > 0 ? Math.round((taken / seats) * 100) : 0;
    const now = Date.now();
    const upcoming = plans
      .filter((p) => p.status === "active" && new Date(p.starts_at).getTime() > now)
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
      .slice(0, 5);
    const busiest = [...plans].sort((a, b) => b.attendees - a.attendees).slice(0, 5);
    const viewed = plans
      .filter((p) => (p.views ?? 0) > 0)
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
      .slice(0, 6);
    return { counts, fill, seats, taken, upcoming, busiest, viewed, total: plans.length };
  })();

  return (
    <div className="mx-auto max-w-[1150px] px-4 pt-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-3">
          <span className="sticker -rotate-2 bg-slab text-lime">🛠 moderator console</span>
        </span>
        <ProfileMenu />
      </div>
      <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
        Keep the <span className="text-hot">adda</span> safe
      </h1>
      <p className="mt-2 max-w-2xl text-inksoft">
        Incident reports, organiser verification requests and website feedback. Actions here are
        logged and only visible to moderators.
      </p>

      {!isAdmin ? (
        <div className="mt-8 rounded-[24px] border-[3px] border-ink bg-card p-8 text-center" style={{ boxShadow: "7px 7px 0 var(--hard)" }}>
          <p className="font-display text-2xl font-extrabold">Admins only</p>
          <p className="mt-2 text-inksoft">
            Your account ({user.email || user.name || "signed in"}) doesn't have the moderator role.
            Access is enforced on the server, not just hidden in the UI.
          </p>
          <p className="mt-2 font-mono text-[11px] text-inksoft">
            role: {user.role ?? "user"} · id: {user.sub}
            {user.email ? ` · ${user.email}` : ""}
          </p>
          {error && <p className="mt-2 font-mono text-xs text-inksoft">{error}</p>}
          <div className="mx-auto mt-6 max-w-sm text-left">
            <label className="mb-1.5 block text-sm font-bold" htmlFor="mod-code">
              Have a moderator code?
            </label>
            <div className="flex gap-2">
              <input
                id="mod-code"
                className="input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="moderator code"
                autoComplete="off"
              />
              <button
                onClick={() => void claim()}
                disabled={claimBusy || !code.trim()}
                className="btn bg-lime px-4 py-2 text-sm disabled:opacity-60"
              >
                {claimBusy ? "checking…" : "use code"}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-inksoft">
              An existing moderator gives this code. It makes this signed-in account a moderator.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link to="/admin/login" className="btn bg-paper px-4 py-2 text-sm">
              sign in as another moderator
            </Link>
            <button onClick={signOut} className="btn bg-card px-4 py-2 text-sm">
              ⎋ log out
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { l: "live events", v: stats.events ?? "—", c: "#CBFF3D" },
              { l: "total registrations", v: stats.joins ?? "—", c: "#2FE6E6" },
              { l: "open reports", v: stats.open_incidents ?? openReports.length, c: "#FF2E86" },
              { l: "verification queue", v: stats.pending_verifications ?? pending.length, c: "#FFC53D" },
            ].map((s) => (
              <StatCard key={s.l} label={s.l} value={s.v} color={s.c} />
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {([
              ["dashboard", "📊 dashboard"],
              ["reports", `🛡️ incident reports${openReports.length ? ` (${openReports.length})` : ""}`],
              ["verify", `✅ verification${pending.length ? ` (${pending.length})` : ""}`],
              ["comments", `💬 comments (${data?.comments?.length ?? 0})`],
              ["organisers", `🎪 organisers (${data?.organisers?.length ?? 0})`],
              ["attendees", `👥 attendees (${data?.plans?.length ?? 0})`],
              ["feedback", `📮 feedback (${data?.feedback.length ?? 0})`],
              ["banners", `★ hero banners (${data?.banners?.filter((b) => b.active).length ?? 0})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`btn px-4 py-2 text-sm ${tab === id ? "bg-slab text-lime" : "bg-card"}`}
              >
                {label}
              </button>
            ))}
            <button onClick={() => void load()} className="btn bg-card px-4 py-2 text-sm">↻ refresh</button>
          </div>

          {error && <p className="mt-3 rounded-xl border-2 border-ink bg-sun/40 px-3 py-2 text-sm font-bold">⚠️ {error}</p>}

          {tab === "dashboard" && (
            <section className="mt-6 space-y-8">
              <div>
                <SectionHead
                  kicker="📡 app outreach"
                  title={<span className="text-3xl sm:text-4xl">How far the app reaches</span>}
                  sub="Real activity only: tracked page views and taps, account counts and promotions. Instagram reach is entered by organisers from their own insights."
                />
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {[
                    { l: "event page views", v: n(stats.views ?? 0), c: "#2FE6E6" },
                    { l: "card clicks", v: n(stats.clicks ?? 0), c: "#CBFF3D" },
                    { l: "registration clicks", v: n(stats.register_clicks ?? 0), c: "#FF4FD8" },
                    { l: "Instagram reach (reported)", v: n(stats.ig_reach ?? 0), c: "#FFC53D" },
                    { l: "accounts", v: n(stats.accounts ?? 0), c: "#6C2BFF" },
                    { l: "organiser accounts", v: n(stats.organisers ?? 0), c: "#FF7A1A" },
                  ].map((s) => (
                    <StatCard key={s.l} label={s.l} value={s.v} color={s.c} />
                  ))}
                </div>

                <p className="label-mono mt-5 text-inksoft">🧾 other numbers</p>
                <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {[
                    { l: "plans created this week", v: n(stats.plans_week ?? 0) },
                    { l: "registrations this week", v: n(stats.joins_week ?? 0) },
                    { l: "reports filed", v: n(stats.reports_total ?? 0) },
                    { l: "verification requests", v: n(stats.verification_requests ?? 0) },
                    { l: "promoted plans running", v: n(stats.promotions_running ?? 0) },
                    { l: "plans in the database", v: n(stats.plans_total ?? board.total) },
                  ].map((s) => (
                    <StatCard key={s.l} label={s.l} value={s.v} muted />
                  ))}
                </div>
              </div>

              <div>
                <SectionHead
                  kicker="👀 who gets seen"
                  title={<span className="text-3xl sm:text-4xl">Top plans by views</span>}
                  sub="Page views, card clicks and registration clicks, counted on adda."
                />
                {board.viewed.length === 0 ? (
                  <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">
                    No tracked views yet. Numbers start as people open plan pages.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card shadow-[5px_5px_0_0_var(--hard)]">
                    <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,4.5rem)] gap-2 border-b-2 border-ink bg-paper2 px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-inksoft sm:grid-cols-[minmax(0,1fr)_repeat(3,5.5rem)]">
                      <span>plan</span>
                      <span className="text-right">views</span>
                      <span className="text-right">clicks</span>
                      <span className="text-right">reg. clicks</span>
                    </div>
                    {board.viewed.map((p) => (
                      <div
                        key={p.id}
                        className="grid grid-cols-[minmax(0,1fr)_repeat(3,4.5rem)] items-center gap-2 border-b-2 border-dashed border-ink/15 px-4 py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_repeat(3,5.5rem)]"
                      >
                        <span className="min-w-0">
                          <Link to={`/events/${p.id}`} className="block truncate text-sm font-bold hover:text-violet">
                            {p.title}
                          </Link>
                          <span className="block truncate font-mono text-[10px] text-inksoft">{p.host_name}</span>
                        </span>
                        <span className="text-right font-mono text-xs">{n(p.views ?? 0)}</span>
                        <span className="text-right font-mono text-xs">{n(p.clicks ?? 0)}</span>
                        <span className="text-right font-mono text-xs">{n(p.register_clicks ?? 0)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <SectionHead
                  kicker="🩺 board health"
                  title={<span className="text-3xl sm:text-4xl">How the board is doing</span>}
                  sub={`${n(board.total)} plans in the database`}
                />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { l: "active", v: board.counts.active, c: "#CBFF3D" },
                    { l: "completed", v: board.counts.completed, c: "#2FE6E6" },
                    { l: "cancelled", v: board.counts.cancelled, c: "#FF2E86" },
                    { l: "capacity filled", v: `${board.fill}%`, c: "#FFC53D" },
                  ].map((s) => (
                    <StatCard key={s.l} label={s.l} value={s.v} color={s.c} />
                  ))}
                </div>
                <div className="mt-4 h-6 overflow-hidden rounded-full border-2 border-ink bg-paper2">
                  <div className="h-full border-r-2 border-ink bg-lime" style={{ width: `${Math.min(100, Math.max(0, board.fill))}%` }} />
                </div>
                <p className="mt-2 font-mono text-[11px] text-inksoft">
                  {n(board.taken)} seats taken of {n(board.seats)} offered, across every plan
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="min-w-0 rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]">
                  <p className="label-mono text-inksoft">📅 next up</p>
                  {board.upcoming.length === 0 ? (
                    <p className="mt-3 text-sm text-inksoft">No active plan starts after today.</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {board.upcoming.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 border-b-2 border-dashed border-ink/20 pb-2 last:border-0">
                          <span className="min-w-0">
                            <Link to={`/events/${p.id}`} className="block truncate text-sm font-bold hover:text-violet">
                              {p.title}
                            </Link>
                            <span className="block truncate font-mono text-[10px] text-inksoft">
                              {p.host_name} · {when(p.starts_at)}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-xs">
                            {p.attendees}/{p.capacity}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="min-w-0 rounded-[22px] border-[2.5px] border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--hard)]">
                  <p className="label-mono text-inksoft">🔥 full house</p>
                  {board.busiest.length === 0 ? (
                    <p className="mt-3 text-sm text-inksoft">No registrations yet.</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {board.busiest.map((p) => {
                        const pct = p.capacity ? Math.round((p.attendees / p.capacity) * 100) : 0;
                        return (
                          <li key={p.id} className="flex items-center justify-between gap-3 border-b-2 border-dashed border-ink/20 pb-2 last:border-0">
                            <span className="min-w-0">
                              <Link to={`/events/${p.id}`} className="block truncate text-sm font-bold hover:text-violet">
                                {p.title}
                              </Link>
                              <span className="block truncate font-mono text-[10px] text-inksoft">{p.host_name}</span>
                            </span>
                            <span className="shrink-0 font-mono text-xs">
                              {p.attendees} going · {pct}%
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          )}

          {tab === "reports" && (
            <section className="mt-6 space-y-3">
              <SectionHead kicker="🛡️ reports" title={<span className="text-3xl sm:text-4xl">Incident queue</span>} sub="Highest severity first. Reports are confidential." />
              {(data?.incidents ?? []).length === 0 && <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">No reports filed yet.</p>}
              {(data?.incidents ?? []).map((i) => (
                <div key={i.id} className="rounded-2xl border-2 border-ink bg-card p-4" style={{ boxShadow: "4px 4px 0 var(--hard)" }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="sticker on-bright text-[10px]" style={{ background: SEV_COLOR[i.severity] ?? "#FFC53D" }}>{i.severity}</span>
                    <span className="label-mono rounded-full border-2 border-ink bg-paper px-2 py-0.5 text-[9px]">{i.category}</span>
                    <span className={`label-mono rounded-full border-2 border-ink px-2 py-0.5 text-[9px] ${i.status === "open" ? "bg-hot on-bright" : i.status === "acknowledged" ? "bg-sun" : "bg-paper2"}`}>{i.status}</span>
                    <span className="ml-auto font-mono text-[11px] text-inksoft">{when(i.created_at)}</span>
                  </div>
                  <p className="mt-2 text-sm">{i.message}</p>
                  <p className="mt-1 font-mono text-[11px] text-inksoft">
                    event: {i.event_title ?? i.event_id} · <Link className="underline" to={`/events/${i.event_id}`}>open plan</Link>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["acknowledged", "resolved"].map((s) => (
                      <button
                        key={s}
                        disabled={busy || i.status === s}
                        onClick={() => void act("/api/admin/incident", { id: i.id, status: s }, `Report marked ${s}`)}
                        className="btn bg-paper px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        mark {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )}

          {tab === "verify" && (
            <section className="mt-6 space-y-3">
              <SectionHead kicker="✅ verification" title={<span className="text-3xl sm:text-4xl">Organiser requests</span>} sub="Approve only after checking an ID and a reachable contact." />
              {(data?.verifications ?? []).length === 0 && <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">No requests yet.</p>}
              {(data?.verifications ?? []).map((v) => (
                <div key={v.id} className="rounded-2xl border-2 border-ink bg-card p-4" style={{ boxShadow: "4px 4px 0 var(--hard)" }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="font-display text-lg">{v.name || v.user_sub}</b>
                    <span className="font-mono text-[11px] text-inksoft">{v.email}</span>
                    <span className={`label-mono ml-auto rounded-full border-2 border-ink px-2 py-0.5 text-[9px] ${v.status === "pending" ? "bg-sun" : v.status === "verified" ? "bg-lime" : "bg-paper2"}`}>{v.status}</span>
                  </div>
                  <p className="mt-2 text-sm">{v.message}</p>
                  <p className="mt-1 font-mono text-[10px] text-inksoft">requested {when(v.created_at)}</p>
                  {v.status === "pending" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button disabled={busy} onClick={() => void act("/api/admin/verify", { requestId: v.id, decision: "verified", note: "Checked by a moderator." }, "Organiser verified")} className="btn bg-lime px-3 py-1.5 text-xs">
                        ✓ verify
                      </button>
                      <button disabled={busy} onClick={() => void act("/api/admin/verify", { requestId: v.id, decision: "rejected", note: "We couldn't confirm the details." }, "Request rejected")} className="btn bg-card px-3 py-1.5 text-xs">
                        ✕ reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {tab === "comments" && (
            <section className="mt-6 space-y-3">
              <SectionHead
                kicker="💬 comments"
                title={<span className="text-3xl sm:text-4xl">Event wall</span>}
                sub="The newest messages across every plan. Removing one keeps the thread readable."
              />
              {(data?.comments ?? []).length === 0 && (
                <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">No comments yet.</p>
              )}
              {(data?.comments ?? []).map((c) => {
                const removed = c.body.startsWith("[removed");
                return (
                  <div key={c.id} className="rounded-2xl border-2 border-ink bg-card p-4" style={{ boxShadow: "4px 4px 0 var(--hard)" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="font-display text-lg">{c.author_name}</b>
                      <Link to={`/events/${c.event_id}`} className="label-mono rounded-full border-2 border-ink bg-paper px-2 py-0.5 text-[9px] hover:underline">
                        {c.event_title ?? c.event_id}
                      </Link>
                      {removed && (
                        <span className="label-mono rounded-full border-2 border-ink bg-paper2 px-2 py-0.5 text-[9px]">removed</span>
                      )}
                      <span className="ml-auto font-mono text-[11px] text-inksoft">{when(c.created_at)}</span>
                    </div>
                    <p className={`mt-2 text-sm ${removed ? "text-inksoft italic" : ""}`}>{c.body}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        disabled={busy || removed}
                        onClick={() => {
                          if (confirmComment !== c.id) {
                            setConfirmComment(c.id);
                            return;
                          }
                          setConfirmComment(null);
                          void act("/api/admin/comment", { id: c.id }, "Comment removed");
                        }}
                        className={`btn px-3 py-1.5 text-xs disabled:opacity-50 ${confirmComment === c.id ? "bg-hot on-bright" : "bg-card"}`}
                      >
                        {removed ? "already removed" : confirmComment === c.id ? "tap again to delete" : "🗑 delete comment"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {tab === "organisers" && (
            <section className="mt-6 space-y-3">
              <SectionHead
                kicker="🎪 organisers"
                title={<span className="text-3xl sm:text-4xl">Hosts on adda</span>}
                sub="Rename a host, flip their verified badge, or remove them and their plans."
              />
              {(data?.organisers ?? []).length === 0 && (
                <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">No organiser accounts yet.</p>
              )}
              {(data?.organisers ?? []).map((o) => {
                const editing = editOrganiser?.sub === o.sub ? editOrganiser : null;
                const verified = o.verified_status === "verified" || Number(o.verified_status) === 1;
                return (
                  <div key={o.sub} className="rounded-2xl border-2 border-ink bg-card p-4" style={{ boxShadow: "4px 4px 0 var(--hard)" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="font-display text-lg">{o.name}</b>
                      <span className={`label-mono rounded-full border-2 border-ink px-2 py-0.5 text-[9px] ${verified ? "bg-lime" : "bg-paper2"}`}>
                        {verified ? "verified" : "unverified"}
                      </span>
                      <span className="font-mono text-[11px] text-inksoft">{o.email || "no email on file"}</span>
                      <span className="ml-auto font-mono text-[11px] text-inksoft">
                        {o.plans} plans · {o.active_plans} live · {o.attendees} RSVPs
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-inksoft">
                      {o.sub}
                      {o.last_plan_at ? ` · last plan ${when(String(o.last_plan_at))}` : ""}
                    </p>

                    {editing ? (
                      <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border-2 border-dashed border-ink/25 bg-paper2 p-3">
                        <label className="block flex-1">
                          <span className="label-mono text-inksoft">display name</span>
                          <input
                            className="input mt-1 min-w-[200px]"
                            maxLength={60}
                            value={editing.name}
                            onChange={(e) => setEditOrganiser({ ...editing, name: e.target.value })}
                          />
                        </label>
                        <label className="flex items-center gap-2 pb-2 text-sm font-bold">
                          <input
                            type="checkbox"
                            checked={editing.verified}
                            onChange={(e) => setEditOrganiser({ ...editing, verified: e.target.checked })}
                          />
                          verified badge
                        </label>
                        <button
                          disabled={busy || editing.name.trim().length < 2}
                          onClick={async () => {
                            const ok = await act(
                              "/api/admin/organiser",
                              { sub: o.sub, action: "update", name: editing.name, verified: editing.verified },
                              "Organiser updated",
                            );
                            if (ok) setEditOrganiser(null);
                          }}
                          className="btn bg-lime px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          save changes
                        </button>
                        <button onClick={() => setEditOrganiser(null)} className="btn bg-card px-3 py-1.5 text-xs">
                          cancel
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          onClick={() => setEditOrganiser({ sub: o.sub, name: o.name, verified })}
                          className="btn bg-paper px-3 py-1.5 text-xs"
                        >
                          ✏️ edit
                        </button>
                        <button
                          disabled={busy}
                          onClick={() =>
                            void act(
                              "/api/admin/organiser",
                              { sub: o.sub, action: "update", verified: !verified },
                              verified ? "Badge removed" : "Organiser verified",
                            )
                          }
                          className="btn bg-card px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          {verified ? "✕ unverify" : "✓ verify"}
                        </button>
                        <button
                          disabled={busy}
                          onClick={async () => {
                            if (confirmId !== o.sub) {
                              setConfirmId(o.sub);
                              return;
                            }
                            if (!window.confirm(`Delete ${o.name} and their ${o.plans} plans? Comments, RSVPs and reports on those plans go too.`)) return;
                            setConfirmId(null);
                            await act("/api/admin/organiser", { sub: o.sub, action: "delete" }, "Organiser removed");
                          }}
                          className={`btn px-3 py-1.5 text-xs disabled:opacity-50 ${confirmId === o.sub ? "bg-hot on-bright" : "bg-card"}`}
                        >
                          {confirmId === o.sub ? "tap again to delete" : "🗑 delete organiser"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {tab === "attendees" && (
            <section className="mt-6 space-y-3">
              <SectionHead
                kicker="👥 attendees"
                title={<span className="text-3xl sm:text-4xl">Who registered</span>}
                sub="Every plan and the people registered for it. Organisers keep their own view in the dashboard; this is the moderator view."
              />
              {(data?.plans ?? []).length === 0 && (
                <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">
                  No plans yet.
                </p>
              )}
              {(data?.plans ?? []).map((p) => {
                const open = roster?.event.id === p.id;
                return (
                  <div key={p.id} className="rounded-2xl border-2 border-ink bg-card p-4" style={{ boxShadow: "4px 4px 0 var(--hard)" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="font-display text-lg">{p.title}</b>
                      <span className={`label-mono rounded-full border-2 border-ink px-2 py-0.5 text-[9px] ${p.status === "active" ? "bg-lime" : "bg-paper2"}`}>
                        {p.status}
                      </span>
                      <span className="ml-auto font-mono text-[11px] text-inksoft">
                        {p.attendees}/{p.capacity} registered · {when(p.starts_at)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-inksoft">
                      {p.host_name} · {p.id}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        disabled={loadingRoster === p.id}
                        onClick={() => {
                          if (open) {
                            setRoster(null);
                            return;
                          }
                          void openRoster(p);
                        }}
                        className="btn bg-paper px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        {loadingRoster === p.id ? "loading…" : open ? "✕ hide list" : "👥 show who joined"}
                      </button>
                      <Link to={`/events/${p.id}`} className="btn bg-card px-3 py-1.5 text-xs">
                        open plan →
                      </Link>
                    </div>
                    {open && roster && (
                      <ul className="mt-3 divide-y-2 divide-ink/10 rounded-xl border-2 border-ink bg-paper px-3 py-1">
                        {roster.attendees.length === 0 && (
                          <li className="py-2 text-sm text-inksoft">No one has registered yet.</li>
                        )}
                        {roster.attendees.map((a, i) => (
                          <li key={`${a.sub}-${i}`} className="flex flex-wrap items-baseline gap-2 py-2 text-sm">
                            <b className="font-display">{a.name || "Adda member"}</b>
                            <span className="font-mono text-[11px] text-inksoft">{a.email || a.sub}</span>
                            <span className="ml-auto font-mono text-[10px] text-inksoft">joined {when(a.joined_at)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {tab === "banners" && (
            <section className="mt-6 space-y-4">
              <SectionHead
                kicker="★ hero banner space"
                title={<span className="text-3xl sm:text-4xl">Sale, occasion & festival banners</span>}
                sub="The slot beside the homepage headline. Every live banner takes a turn there, newest first."
              />

              <div
                className="rounded-[22px] border-[2.5px] border-ink bg-card p-4"
                style={{ boxShadow: "5px 5px 0 var(--hard)" }}
              >
                <p className="label-mono text-violet">new banner</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {BANNER_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, kind: k.id }))}
                      className={`btn px-3 py-1.5 text-xs ${form.kind === k.id ? "on-bright" : "bg-paper"}`}
                      style={form.kind === k.id ? { background: k.color } : undefined}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 rounded-2xl border-2 border-ink bg-paper2 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="label-mono text-inksoft">picture (optional)</span>
                    <span className="font-mono text-[10px] text-inksoft">PNG, JPG or WebP · under 10 MB</span>
                  </div>
                  {form.image ? (
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <img
                        src={form.image}
                        alt="banner picture preview"
                        className="h-20 w-32 rounded-xl border-2 border-ink object-cover"
                      />
                      <span className="max-w-[260px] truncate font-mono text-[10px] text-inksoft">
                        {form.image}
                      </span>
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, image: "" }))}
                        className="btn bg-card px-3 py-1.5 text-xs"
                      >
                        ✕ remove
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <label
                        className={`btn bg-card px-3 py-1.5 text-xs ${uploading ? "opacity-50" : "cursor-pointer"}`}
                      >
                        {uploading ? "uploading…" : "📷 upload picture"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setUploading(true);
                            const res = await uploadCover(file);
                            setUploading(false);
                            if (res.url) {
                              setForm((f) => ({ ...f, image: res.url! }));
                              pushToast({ emoji: "🖼", title: "Picture added", sub: "Pick a size below, then publish", color: "#2FE6E6" });
                            } else {
                              pushToast({ emoji: "😵", title: "Upload failed", sub: res.error, color: "#FF2E86" });
                            }
                          }}
                        />
                      </label>
                      <input
                        className="input min-w-[200px] flex-1"
                        value={form.image}
                        onChange={(e) => setForm((f) => ({ ...f, image: e.target.value.trim() }))}
                        placeholder="or paste an https:// image link"
                      />
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="block">
                      <span className="label-mono text-inksoft">width px</span>
                      <input
                        type="number"
                        min={0}
                        max={900}
                        className="input mt-1 w-[92px]"
                        value={form.imageWidth}
                        onChange={(e) => setForm((f) => ({ ...f, imageWidth: e.target.value }))}
                        placeholder="auto"
                      />
                    </label>
                    <label className="block">
                      <span className="label-mono text-inksoft">height px</span>
                      <input
                        type="number"
                        min={0}
                        max={600}
                        className="input mt-1 w-[92px]"
                        value={form.imageHeight}
                        onChange={(e) => setForm((f) => ({ ...f, imageHeight: e.target.value }))}
                        placeholder="auto"
                      />
                    </label>
                    <div className="flex flex-wrap gap-1.5 pb-0.5">
                      {[
                        { l: "strip 900×120", w: "900", h: "120" },
                        { l: "wide 560×220", w: "560", h: "220" },
                        { l: "square 320×320", w: "320", h: "320" },
                        { l: "auto", w: "", h: "" },
                      ].map((p) => (
                        <button
                          key={p.l}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, imageWidth: p.w, imageHeight: p.h }))}
                          className="btn bg-card px-2 py-1 text-[10px]"
                        >
                          {p.l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-inksoft">
                    custom size in pixels · blank means fill the slot width, 180px tall
                  </p>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="label-mono text-inksoft">headline</span>
                    <input
                      className="input mt-1"
                      maxLength={80}
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      placeholder="Diwali night market — 20% off everything"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono text-inksoft">one-liner (optional)</span>
                    <input
                      className="input mt-1"
                      maxLength={160}
                      value={form.subtitle}
                      onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                      placeholder="Sector 17 plaza · 6 PM to midnight"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono text-inksoft">button text</span>
                    <input
                      className="input mt-1"
                      maxLength={28}
                      value={form.ctaLabel}
                      onChange={(e) => setForm((f) => ({ ...f, ctaLabel: e.target.value }))}
                      placeholder="Know more"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono text-inksoft">link (/page or https://…)</span>
                    <input
                      className="input mt-1"
                      maxLength={300}
                      value={form.ctaUrl}
                      onChange={(e) => setForm((f) => ({ ...f, ctaUrl: e.target.value }))}
                      placeholder="/events/e1"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono text-inksoft">ends on (optional)</span>
                    <input
                      type="date"
                      className="input mt-1"
                      value={form.endsAt}
                      onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={busy || form.title.trim().length < 3}
                      onClick={async () => {
                        const ok = await act(
                          "/api/admin/banner",
                          {
                            action: "create",
                            ...form,
                            endsAt: form.endsAt ? new Date(`${form.endsAt}T23:59:00`).toISOString() : null,
                            image: form.image || null,
                            imageWidth: Number(form.imageWidth) || 0,
                            imageHeight: Number(form.imageHeight) || 0,
                          },
                          "Banner published",
                        );
                        if (ok)
                          setForm((f) => ({
                            ...f,
                            title: "",
                            subtitle: "",
                            ctaLabel: "",
                            endsAt: "",
                            image: "",
                            imageWidth: "",
                            imageHeight: "",
                          }));
                      }}
                      className="btn w-full bg-lime text-sm disabled:opacity-50"
                    >
                      publish to hero →
                    </button>
                  </div>
                </div>
                <p className="mt-2 font-mono text-[10px] text-inksoft">
                  publish first, then check the homepage. Pause takes it down immediately.
                </p>
              </div>

              <div className="space-y-3">
                {(data?.banners ?? []).length === 0 && (
                  <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">
                    No banners yet — the hero shows its empty banner space.
                  </p>
                )}
                {(data?.banners ?? []).map((b) => {
                  const meta = BANNER_KINDS.find((k) => k.id === b.kind) ?? BANNER_KINDS[0]!;
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border-2 border-ink bg-card p-4"
                      style={{ boxShadow: "4px 4px 0 var(--hard)" }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="sticker on-bright text-[10px]" style={{ background: meta.color }}>
                          {meta.label}
                        </span>
                        <span
                          className={`label-mono rounded-full border-2 border-ink px-2 py-0.5 text-[9px] ${
                            b.active ? "bg-lime" : "bg-paper2"
                          }`}
                        >
                          {b.active ? "live" : "paused"}
                        </span>
                        <b className="font-display text-lg">{b.title}</b>
                        <span className="ml-auto font-mono text-[11px] text-inksoft">
                          {b.ends_at ? `ends ${when(String(b.ends_at))}` : "no end date"}
                        </span>
                      </div>
                      {b.image && (
                        <div className="mt-2 flex flex-wrap items-end gap-3">
                          <img
                            src={b.image}
                            alt=""
                            className="h-16 w-28 rounded-lg border-2 border-ink object-cover"
                          />
                          <span className="font-mono text-[10px] text-inksoft">
                            picture {b.image_w || "auto"}×{b.image_h || "auto"} px
                          </span>
                        </div>
                      )}
                      {b.subtitle && <p className="mt-1 text-sm text-inksoft">{b.subtitle}</p>}
                      <p className="mt-1 font-mono text-[10px] text-inksoft">
                        {b.cta_label} → {b.cta_url}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          disabled={busy}
                          onClick={() => void act("/api/admin/banner", { action: "toggle", id: b.id }, b.active ? "Banner paused" : "Banner live")}
                          className="btn bg-paper px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          {b.active ? "⏸ pause" : "▶ publish"}
                        </button>
                        <button
                          disabled={busy}
                          onClick={async () => {
                            if (confirmId !== b.id) {
                              setConfirmId(b.id);
                              return;
                            }
                            setConfirmId(null);
                            await act("/api/admin/banner", { action: "delete", id: b.id }, "Banner deleted");
                          }}
                          className={`btn px-3 py-1.5 text-xs disabled:opacity-50 ${confirmId === b.id ? "bg-hot on-bright" : "bg-card"}`}
                        >
                          {confirmId === b.id ? "tap again to delete" : "🗑 delete"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {tab === "feedback" && (
            <section className="mt-6 space-y-3">
              <SectionHead kicker="💬 feedback" title={<span className="text-3xl sm:text-4xl">Website feedback</span>} sub="Every note from the feedback page lands here." />
              {(data?.feedback ?? []).length === 0 && <p className="rounded-2xl border-2 border-dashed border-ink/40 bg-card p-6 text-center text-sm text-inksoft">No notes yet.</p>}
              {(data?.feedback ?? []).map((f) => (
                <div key={f.id} className="rounded-2xl border-2 border-ink bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{f.name}</b>
                    <span className="font-mono text-xs">{"★".repeat(f.rating)}</span>
                    <span className="ml-auto font-mono text-[10px] text-inksoft">{when(f.created_at)}</span>
                  </div>
                  <p className="mt-1 text-sm">{f.message}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (confirmFeedback !== f.id) {
                          setConfirmFeedback(f.id);
                          return;
                        }
                        setConfirmFeedback(null);
                        await act("/api/admin/feedback", { id: f.id, action: "delete" }, "Feedback deleted");
                      }}
                      className={`btn px-3 py-1.5 text-xs disabled:opacity-50 ${confirmFeedback === f.id ? "bg-hot on-bright" : "bg-card"}`}
                    >
                      {confirmFeedback === f.id ? "tap again to delete" : "🗑 delete"}
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
