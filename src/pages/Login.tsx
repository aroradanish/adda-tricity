import { motion } from "framer-motion";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { signInUrl } from "../api";
import { auth, authError, authReady, signInEmail, signInGoogle, signUpEmail } from "../firebase";

const GoogleG = () => (
  <svg viewBox="0 0 48 48" aria-hidden className="h-5 w-5">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

/* Only ever bounce back to a path on this site. A crafted ?next=https://evil.example
   would otherwise turn sign-in into an open redirect. */
export function safeNext(raw: string | null | undefined): string {
  const fallback = "/";
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/* Firebase accepts 6 characters; 8 is the current floor for a new password. */
const MIN_PASSWORD = 8;

export default function Login() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void authReady.then(() => {
      if (live && auth.currentUser) window.location.assign(next);
    });
    return () => {
      live = false;
    };
  }, [next]);

  /* The store greets the person after the reload this page causes. */
  const finish = (kind: "new" | "back") => {
    try {
      sessionStorage.setItem("adda-auth-flash", kind);
    } catch {
      /* storage blocked — the account still works, only the toast is lost */
    }
    window.location.assign(next);
  };

  const withBusy = async (fn: () => Promise<unknown>, kind: "new" | "back") => {
    setBusy(true);
    setError("");
    try {
      await fn();
      finish(kind);
    } catch (err) {
      setError(authError(err));
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === "up" && password.length < MIN_PASSWORD) {
      setError(`Password needs at least ${MIN_PASSWORD} characters.`);
      return;
    }
    void withBusy(async () => {
      if (mode === "up") await signUpEmail(email, password, name);
      else await signInEmail(email, password);
    }, mode === "up" ? "new" : "back");
  };

  /* A Google popup tells us itself whether this is a brand-new account. */
  const google = () =>
    void withBusy(async () => {
      const cred = await signInGoogle();
      const fresh = cred.user.metadata.creationTime === cred.user.metadata.lastSignInTime;
      if (fresh) {
        try {
          sessionStorage.setItem("adda-auth-flash", "new");
        } catch {
          /* ignore */
        }
      }
    }, "back");

  return (
    <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1280px] items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="pointer-events-none absolute inset-0 dotgrid opacity-40" />
      <div className="anim-gradient pointer-events-none absolute -top-20 -left-20 h-[380px] w-[380px] rounded-full bg-lime/40 blur-3xl" />
      <div
        className="anim-gradient pointer-events-none absolute right-0 bottom-0 h-[340px] w-[340px] rounded-full bg-pink/30 blur-3xl"
        style={{ animationDelay: "2s" }}
      />

      {/* -------- pitch -------- */}
      <div className="relative">
        <motion.span
          initial={{ opacity: 0, y: -10, rotate: -6 }}
          animate={{ opacity: 1, y: 0, rotate: -2 }}
          transition={{ duration: 0.45 }}
          className="sticker bg-cyan"
        >
          🔑 one tap · no card · no spam
        </motion.span>
        <h1 className="mt-5 font-display text-[14vw] leading-[0.85] font-extrabold sm:text-6xl lg:text-[4.4rem]">
          <motion.span
            className="mr-3 inline-block text-ink"
            initial={{ opacity: 0, y: 40, rotate: -6 }}
            animate={{ opacity: 1, y: 0, rotate: -2 }}
            transition={{ type: "spring", stiffness: 140, damping: 12 }}
          >
            GET IN
          </motion.span>
          <motion.span
            className="inline-block text-violet"
            style={{ textShadow: "4px 4px 0 rgba(22,18,31,.12)" }}
            initial={{ opacity: 0, y: 40, rotate: 5 }}
            animate={{ opacity: 1, y: 0, rotate: -2 }}
            transition={{ delay: 0.1, type: "spring", stiffness: 140, damping: 12 }}
          >
            THE ADDA
          </motion.span>
        </h1>
        <p className="mt-4 max-w-lg text-lg leading-snug text-inksoft">
          Sign in to <b className="text-ink">create events</b>, register for them, use each
          event's group chat and open your own promoter dashboard. Browsing stays open to everyone.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {[
            { e: "🪧", t: "Publish in 30 sec" },
            { e: "💬", t: "Event group chats" },
            { e: "📈", t: "Boost your plan" },
          ].map((f) => (
            <span key={f.t} className="sticker bg-card">
              {f.e} {f.t}
            </span>
          ))}
        </div>
      </div>

      {/* -------- auth card -------- */}
      <div className="relative rounded-[26px] border-[3px] border-ink bg-card p-6 shadow-[9px_9px_0_0_var(--hard)] sm:p-7">
        <div className="mb-5 flex gap-2">
          {(["in", "up"] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setMode(m);
                setError("");
              }}
              className={`btn flex-1 px-4 py-2.5 text-sm ${mode === m ? "bg-slab text-lime" : "bg-paper"}`}
            >
              {m === "in" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        <button
          onClick={google}
          disabled={busy}
          className="btn w-full bg-card px-4 py-3 text-base disabled:opacity-60"
        >
          <GoogleG /> Continue with Google
        </button>

        <div className="my-4 flex items-center gap-3">
          <span className="h-0.5 flex-1 bg-slab/15" />
          <span className="label-mono text-inksoft">or with email</span>
          <span className="h-0.5 flex-1 bg-slab/15" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === "up" && (
            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="l-name">
                Your name
              </label>
              <input
                id="l-name"
                className="input"
                placeholder="Amanpreet S."
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={40}
              />
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-sm font-bold" htmlFor="l-email">
              Email address
            </label>
            <input
              id="l-email"
              type="email"
              className="input"
              placeholder="you@tricity.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold" htmlFor="l-pass">
              Password {mode === "up" && <span className="font-normal text-inksoft">(at least {MIN_PASSWORD} characters)</span>}
            </label>
            <input
              id="l-pass"
              type="password"
              className="input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "up" ? "new-password" : "current-password"}
              minLength={6}
              required
            />
          </div>

          {error && (
            <p className="rounded-xl border-2 border-ink bg-sun/40 px-3 py-2 text-sm font-bold text-ink">
              ⚠️ {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn btn-lg w-full bg-lime disabled:opacity-60">
            {busy ? "Hang on…" : mode === "up" ? "Create my account →" : "Sign me in →"}
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-2 text-center text-sm">
          <button
            onClick={() => {
              setMode(mode === "in" ? "up" : "in");
              setError("");
            }}
            className="font-bold text-violet hover:underline"
          >
            {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
          <div className="flex items-center justify-center gap-3 text-xs text-inksoft">
            <Link to="/" className="hover:text-violet hover:underline">
              ← keep browsing as a guest
            </Link>
            <span aria-hidden>·</span>
            <Link to="/safety" className="hover:text-violet hover:underline">
              safety &amp; privacy
            </Link>
            <span aria-hidden>·</span>
            <a href={signInUrl(next)} className="hover:text-violet hover:underline">
              use one-tap sign-in instead
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
