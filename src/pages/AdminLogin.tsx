import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, endCookieSession } from "../api";
import { auth, authError, authReady, signInEmail, signOutAll } from "../firebase";

/* A separate door for moderators: same Firebase accounts as /login, but with no
   sign-up, no Google popup and no "keep browsing" detour — it checks the
   moderator role on the server before letting anyone into /admin. */
export default function AdminLogin() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState(
    params.get("denied") ? "That account isn't a moderator. Ask an existing moderator to give it the admin role." : "",
  );

  useEffect(() => {
    let live = true;
    void authReady.then(async () => {
      if (!live) return;
      if (!auth.currentUser) {
        setChecking(false);
        return;
      }
      const res = await api("/api/admin/overview");
      if (!live) return;
      if (res.status === 200) {
        window.location.assign("/duck");
        return;
      }
      setChecking(false);
    });
    return () => {
      live = false;
    };
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    void (async () => {
      try {
        await signInEmail(email, password);
        let res = await api("/api/admin/overview");
        /* not a moderator yet? the code from an existing moderator hands this
           account the role, then the check runs again. */
        if (res.status === 403 && code.trim()) {
          const claim = await api<{ ok: boolean }>("/api/admin/claim", {
            method: "POST",
            body: { code: code.trim() },
          });
          if (claim.status === 200) {
            res = await api("/api/admin/overview");
          } else if (claim.error) {
            await Promise.allSettled([signOutAll(), endCookieSession()]);
            setError(claim.error);
            setBusy(false);
            return;
          }
        }
        if (res.status === 200) {
          window.location.assign("/duck");
          return;
        }
        /* signed in but not a moderator: drop both sessions (Firebase and the
           one-tap cookie) so the header stops showing them as signed in. */
        await Promise.allSettled([signOutAll(), endCookieSession()]);
        if (res.status === 403) {
          window.location.replace("/admin/login?denied=1");
          return;
        }
        setError(
          res.status === 0
            ? "The backend isn't reachable right now — try again in a moment."
            : `Couldn't verify the moderator role (${res.status}).`,
        );
      } catch (err) {
        setError(authError(err));
      }
      setBusy(false);
    })();
  };

  return (
    <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] max-w-[760px] items-center px-4 py-12 sm:px-6">
      <div className="pointer-events-none absolute inset-0 dotgrid opacity-40" />
      <div className="pointer-events-none absolute -top-16 left-0 h-[320px] w-[320px] rounded-full bg-violet/25 blur-3xl" />

      <div className="relative">
        <span className="sticker -rotate-2 bg-slab text-lime">🔐 moderators only</span>
        <h1 className="mt-5 font-display text-5xl leading-[0.9] font-extrabold sm:text-6xl">
          Admin <span className="text-violet">door</span>
        </h1>
        <p className="mt-3 max-w-lg text-inksoft">
          Sign in with a moderator account to open the console: incident reports, organiser
          verification, feedback and hero banners. Regular visitors should use the{" "}
          <Link to="/login" className="font-bold text-violet hover:underline">
            normal sign-in
          </Link>
          .
        </p>

        <form onSubmit={submit} className="mt-6 rounded-[26px] border-[3px] border-ink bg-card p-6 shadow-[9px_9px_0_0_var(--hard)] sm:p-7">
          {checking ? (
            <p className="label-mono animate-pulse text-inksoft">checking your session…</p>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-bold" htmlFor="a-email">
                  Moderator email
                </label>
                <input
                  id="a-email"
                  type="email"
                  className="input"
                  placeholder="moderator@adda.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold" htmlFor="a-pass">
                  Password
                </label>
                <input
                  id="a-pass"
                  type="password"
                  className="input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold" htmlFor="a-code">
                  Moderator code <span className="font-normal text-inksoft">(only if you were given one)</span>
                </label>
                <input
                  id="a-code"
                  className="input"
                  placeholder="moderator code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="off"
                />
              </div>

              {error && (
                <p className="rounded-xl border-2 border-ink bg-sun/40 px-3 py-2 text-sm font-bold text-ink">
                  ⚠️ {error}
                </p>
              )}

              <button type="submit" disabled={busy} className="btn btn-lg w-full bg-lime disabled:opacity-60">
                {busy ? "Checking role…" : "Open the console →"}
              </button>
            </div>
          )}
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-inksoft">
          <Link to="/" className="hover:text-violet hover:underline">
            ← back to the feed
          </Link>
          <span aria-hidden>·</span>
          <Link to="/login" className="hover:text-violet hover:underline">
            normal sign-in
          </Link>
        </div>
      </div>
    </div>
  );
}
