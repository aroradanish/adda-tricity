import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { authError, sendPasswordReset, updateDisplayName } from "../firebase";
import { useApp } from "../store";
import { applyTheme, currentTheme, type Theme } from "../theme";
import { Avatar } from "./ui";

const initialsOf = (name?: string, email?: string) =>
  (name || email || "You")
    .split(/[\s._-]+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 3)
    .toUpperCase() || "U";

const firstOf = (name?: string, email?: string) =>
  (name || email || "You").split(" ")[0] ?? "You";

const itemClass =
  "flex w-full items-center gap-2 rounded-xl border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-ink hover:bg-paper";

/**
 * Account button: opens the account menu — profile, hosted plans, bookings,
 * saved plans, promotion pricing and settings — plus reset password / log out.
 * `variant="panel"` drops the trigger and renders the menu inline (used inside
 * the mobile menu).
 */
export function ProfileMenu({ variant = "compact" }: { variant?: "compact" | "panel" }) {
  const { user, signOut, pushToast, saved } = useApp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [settings, setSettings] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => currentTheme());
  const [name, setName] = useState(user?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  const initials = initialsOf(user.name, user.email);
  const who = firstOf(user.name, user.email);

  const openProfile = () => {
    setName(user.name ?? "");
    setError("");
    setEditing(true);
    setOpen(false);
  };

  const openSettings = () => {
    setTheme(currentTheme());
    setSettings(true);
    setOpen(false);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (next.length < 2) {
      setError("Your name needs at least 2 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateDisplayName(next);
      pushToast({ emoji: "✓", title: "Profile updated", sub: next, color: "#CBFF3D" });
      setEditing(false);
    } catch (err) {
      setError(authError(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    setOpen(false);
    if (!user.email) {
      pushToast({ emoji: "😵", title: "No email on this account", sub: "Add an email first", color: "#FF2E86" });
      return;
    }
    try {
      await sendPasswordReset(user.email);
      pushToast({
        emoji: "📮",
        title: "Reset link sent",
        sub: `Check ${user.email} for the password link`,
        color: "#2FE6E6",
      });
    } catch (err) {
      pushToast({ emoji: "😵", title: "Couldn't send the reset link", sub: authError(err), color: "#FF2E86" });
    }
  };

  const pickTheme = (next: Theme) => {
    applyTheme(next);
    setTheme(next);
  };

  const actions = (
    <>
      <button type="button" className={itemClass} onClick={openProfile} role="menuitem">
        <span aria-hidden>👤</span> My profile
      </button>
      <Link to="/dashboard" onClick={() => setOpen(false)} className={itemClass} role="menuitem">
        <span aria-hidden>🪧</span> My hosted events
      </Link>
      <Link to="/dashboard#bookings" onClick={() => setOpen(false)} className={itemClass} role="menuitem">
        <span aria-hidden>🎟️</span> My bookings
      </Link>
      <Link to="/dashboard#saved" onClick={() => setOpen(false)} className={itemClass} role="menuitem">
        <span aria-hidden>🔖</span> Saved events
        {saved.length > 0 && (
          <span className="ml-auto rounded-full border-2 border-ink bg-paper px-1.5 font-mono text-[10px]">
            {saved.length}
          </span>
        )}
      </Link>
      <Link to="/promote" onClick={() => setOpen(false)} className={itemClass} role="menuitem">
        <span aria-hidden>◈</span> Promote &amp; pricing
      </Link>
      <button type="button" className={itemClass} onClick={openSettings} role="menuitem">
        <span aria-hidden>⚙️</span> Settings
      </button>

      <div className="my-1 border-t-2 border-ink/15" />

      <button type="button" className={itemClass} onClick={() => void resetPassword()} role="menuitem">
        <span aria-hidden>🔑</span> Reset password
      </button>
      <button
        type="button"
        className={`${itemClass} text-hot`}
        onClick={() => {
          setOpen(false);
          signOut();
        }}
        role="menuitem"
      >
        <span aria-hidden>⎋</span> Log out
      </button>
    </>
  );

  const header = (
    <div className="mb-1 border-b-2 border-ink/15 px-2 pt-1 pb-2">
      <p className="truncate text-sm font-bold">{user.name || "Your account"}</p>
      <p className="truncate font-mono text-[11px] text-inksoft">{user.email || "no email"}</p>
    </div>
  );

  return (
    <>
      {variant === "compact" ? (
        <div ref={wrap} className="relative">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
            title={`Signed in as ${user.name || user.email || "you"} — your account`}
            className="btn on-bright px-3 py-1.5 text-sm"
            style={{ background: "#2FE6E6" }}
          >
            <Avatar initials={initials} color="#2FE6E6" size={22} />
            <span className="max-w-24 truncate">{who}</span>
            <span className="text-[10px] leading-none" aria-hidden>
              ▼
            </span>
          </button>

          {open && (
            <div
              role="menu"
              className="absolute top-full right-0 z-[9500] mt-2 w-64 rounded-2xl border-[2.5px] border-ink bg-card p-2"
              style={{ boxShadow: "5px 5px 0 var(--hard)" }}
            >
              {header}
              {actions}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border-2 border-ink bg-card p-2">
          {header}
          {actions}
        </div>
      )}

      {editing &&
        createPortal(
          <div
            className="fixed inset-0 z-[10003] grid place-items-center bg-ink/50 px-4 py-8"
            role="dialog"
            aria-modal="true"
            aria-label="My profile"
          >
            <div
              className="w-full max-w-md rounded-[24px] border-[3px] border-ink bg-card p-5"
              style={{ boxShadow: "7px 7px 0 var(--hard)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-2xl font-extrabold">My profile</p>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  aria-label="Close"
                  className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-paper text-base"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={saveProfile} className="mt-4 space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar initials={initialsOf(name, user.email)} color="#2FE6E6" size={46} />
                  <p className="text-xs text-inksoft">
                    Your initials come from your display name and show up on events you host and your joins.
                  </p>
                </div>

                <label className="block">
                  <span className="label-mono text-inksoft">display name</span>
                  <input
                    className="input mt-1"
                    value={name}
                    maxLength={60}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    autoFocus
                  />
                </label>

                <label className="block">
                  <span className="label-mono text-inksoft">email</span>
                  <input className="input mt-1" value={user.email ?? "no email"} readOnly disabled />
                </label>

                {error && (
                  <p className="rounded-xl border-2 border-ink bg-hot/20 px-3 py-2 text-sm font-bold">⚠️ {error}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="submit" disabled={busy} className="btn bg-lime px-4 text-sm disabled:opacity-50">
                    {busy ? "saving…" : "save changes"}
                  </button>
                  <button type="button" onClick={() => void resetPassword()} className="btn bg-paper px-4 text-sm">
                    🔑 reset password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      signOut();
                    }}
                    className="btn bg-card px-4 text-sm"
                  >
                    ⎋ log out
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {settings &&
        createPortal(
          <div
            className="fixed inset-0 z-[10003] grid place-items-center bg-ink/50 px-4 py-8"
            role="dialog"
            aria-modal="true"
            aria-label="Settings"
          >
            <div
              className="w-full max-w-md rounded-[24px] border-[3px] border-ink bg-card p-5"
              style={{ boxShadow: "7px 7px 0 var(--hard)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-2xl font-extrabold">Settings</p>
                <button
                  type="button"
                  onClick={() => setSettings(false)}
                  aria-label="Close"
                  className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-paper text-base"
                >
                  ✕
                </button>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <p className="label-mono text-inksoft">appearance</p>
                  <div className="mt-2 flex gap-2">
                    {(["light", "dark"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => pickTheme(t)}
                        aria-pressed={theme === t}
                        className={`btn px-4 text-sm ${theme === t ? "on-bright" : "bg-paper"}`}
                        style={theme === t ? { background: "#16121F", color: "#CBFF3D" } : undefined}
                      >
                        {t === "light" ? "☀️ light" : "🌙 dark"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="label-mono text-inksoft">account</p>
                  <div className="mt-2 space-y-2">
                    <button type="button" onClick={openProfile} className={itemClass}>
                      <span aria-hidden>👤</span> Edit my profile
                    </button>
                    <button type="button" onClick={() => void resetPassword()} className={itemClass}>
                      <span aria-hidden>🔑</span> Send a password reset link
                    </button>
                    <Link to="/safety" onClick={() => setSettings(false)} className={itemClass}>
                      <span aria-hidden>🛡</span> Safety &amp; privacy
                    </Link>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t-2 border-ink/15 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSettings(false);
                      signOut();
                    }}
                    className="btn bg-card px-4 text-sm text-hot"
                  >
                    ⎋ log out
                  </button>
                  <button type="button" onClick={() => setSettings(false)} className="btn bg-lime px-4 text-sm">
                    done
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
