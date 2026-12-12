import { motion } from "framer-motion";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { useApp } from "../store";
import { Reveal, SectionHead } from "../components/ui";

interface FeedbackItem {
  name: string;
  rating: number;
  message: string;
  created_at: string;
}

const relative = (stamp: string) => {
  const d = new Date(stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z");
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (Number.isNaN(d.getTime())) return "";
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
};

export default function Feedback() {
  const { mode, user, pushToast } = useApp();
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [wall, setWall] = useState<FeedbackItem[]>([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let dead = false;
    void api<{ feedback: FeedbackItem[]; total: number }>("/api/feedback").then((res) => {
      if (dead || res.status !== 200 || !res.data) return;
      setWall(res.data.feedback);
      setTotal(res.data.total);
    });
    return () => {
      dead = true;
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const text = message.trim();
    if (text.length < 5) {
      pushToast({ emoji: "✍️", title: "A little more detail", sub: "At least 5 characters, please", color: "#FFC53D" });
      return;
    }
    if (!user && !name.trim()) {
      pushToast({ emoji: "👋", title: "Who's this?", sub: "Drop your name so we can thank you", color: "#2FE6E6" });
      return;
    }
    setBusy(true);
    const mine: FeedbackItem = {
      name: user ? (user.name || user.email?.split("@")[0] || "You") : name.trim().slice(0, 40),
      rating,
      message: text,
      created_at: new Date().toISOString(),
    };

    const res = await api<{ ok: boolean }>("/api/feedback", {
      method: "POST",
      body: { message: text, rating, name: mine.name },
    });

    if (res.status === 201 || mode === "local") {
      setWall((prev) => [mine, ...prev].slice(0, 12));
      setTotal((t) => t + 1);
      setSent(true);
      setMessage("");
      pushToast({ emoji: "💛", title: "Feedback sent", sub: "Thanks — it's in the adda inbox now", color: "#CBFF3D" });
      window.setTimeout(() => setSent(false), 4000);
    } else {
      pushToast({
        emoji: "😵",
        title: "Couldn't send that",
        sub: res.error || "Try again in a second",
        color: "#FF2E86",
      });
    }
    setBusy(false);
  };

  const avg = wall.length ? wall.reduce((n, f) => n + f.rating, 0) / wall.length : 0;

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-8 sm:px-6">
      <span className="sticker -rotate-2 bg-pink">🗣 feedback · we read every line</span>
      <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
        Tear it <span className="text-violet">apart</span>
      </h1>
      <p className="mt-2 max-w-xl text-inksoft">
        Broken button? Wish list? A kind of event the Tricity is missing? Send it here — every note
        lands in the adda inbox and is read by the people building this.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.05fr]">
        {/* -------- form -------- */}
        <div className="h-fit rounded-[24px] border-[2.5px] border-ink bg-card p-5 shadow-[6px_6px_0_0_var(--hard)] sm:p-6">
          <SectionHead kicker="📝 leave a note" title={<span className="text-4xl sm:text-5xl">How's adda treating you?</span>} />

          <form onSubmit={submit} className="space-y-4">
            <div>
              <p className="label-mono pb-2 text-inksoft">your rating</p>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <motion.button
                    key={n}
                    type="button"
                    whileTap={{ scale: 0.85, rotate: -12 }}
                    onClick={() => setRating(n)}
                    aria-label={`${n} star${n > 1 ? "s" : ""}`}
                    className={`grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink text-2xl transition ${
                      n <= rating ? "bg-sun" : "bg-paper opacity-45"
                    }`}
                    style={{ boxShadow: n <= rating ? "3px 3px 0 var(--hard)" : undefined }}
                  >
                    ⭐
                  </motion.button>
                ))}
              </div>
              <p className="mt-2 font-mono text-[11px] text-inksoft">
                {rating === 5 ? "goated — thank you 🙏" : rating >= 4 ? "solid, tell us what's missing" : rating >= 3 ? "mid — what's the issue?" : "ouch. tell us exactly where it hurts"}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="fb-message">
                What's on your mind?
              </label>
              <textarea
                id="fb-message"
                className="input min-h-32 resize-y"
                placeholder="The weekend filter should have a 'cheap eats' option…"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={600}
                required
              />
              <p className="mt-1 text-right font-mono text-[10px] text-inksoft">{message.length}/600</p>
            </div>

            {!user && (
              <div>
                <label className="mb-1.5 block text-sm font-bold" htmlFor="fb-name">
                  Your name
                </label>
                <input
                  id="fb-name"
                  className="input"
                  placeholder="Amanpreet S."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  required
                />
              </div>
            )}

            {user && (
              <p className="rounded-xl border-2 border-dashed border-ink/40 bg-paper px-3 py-2 font-mono text-[11px] text-inksoft">
                sending as <b className="text-ink">{user.name || user.email}</b> — signed in
              </p>
            )}

            <button type="submit" disabled={busy} className="btn btn-lg w-full bg-lime disabled:opacity-60">
              {sent ? "✓ sent — thank you!" : busy ? "sending…" : "Send it →"}
            </button>

            <p className="font-mono text-[10px] text-inksoft">
              {mode === "local"
                ? "demo mode · not connected to the backend, your note stays in this tab"
                : "notes are stored privately and shown on this wall · up to 5 per hour"}
            </p>
          </form>
        </div>

        {/* -------- wall -------- */}
        <div>
          <SectionHead
            kicker={`🗂 ${total + (wall.length ? 0 : 0)} notes so far`}
            title={<span className="text-4xl sm:text-5xl">The wall</span>}
            sub={wall.length ? "Latest notes from the Tricity — the good, the bad and the feature requests." : "Be the first voice on the wall."}
          />

          {wall.length > 0 && (
            <div className="mb-4 flex items-center gap-3">
              <span
                className="rounded-2xl border-2 border-ink bg-sun px-4 py-2 font-display text-xl font-extrabold"
                style={{ boxShadow: "3px 3px 0 var(--hard)" }}
              >
                {avg.toFixed(1)}★
              </span>
              <span className="font-mono text-xs text-inksoft">average across {total || wall.length} notes</span>
            </div>
          )}

          <div className="space-y-3">
            {wall.length === 0 && (
              <p className="rounded-[22px] border-2 border-dashed border-ink/50 bg-card p-6 text-center text-sm text-inksoft">
                No notes yet — yours will be the first.
              </p>
            )}
            {wall.map((f, i) => (
              <Reveal key={`${f.created_at}-${i}`} delay={Math.min(i * 0.04, 0.3)}>
                <div
                  className={`rounded-2xl border-2 border-ink p-4 ${i % 3 === 0 ? "bg-paper2" : "bg-card"}`}
                  style={{ boxShadow: "4px 4px 0 var(--hard)" }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate font-bold">{f.name}</p>
                    <p className="shrink-0 font-mono text-xs">{"★".repeat(f.rating)}<span className="opacity-25">{"★".repeat(5 - f.rating)}</span></p>
                  </div>
                  <p className="mt-1.5 text-sm leading-snug">{f.message}</p>
                  <p className="mt-2 font-mono text-[10px] text-inksoft">{relative(f.created_at)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}