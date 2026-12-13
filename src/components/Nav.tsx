import { motion } from "framer-motion";
import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { applyTheme, currentTheme, type Theme } from "../theme";
import { reopenConsent } from "../consent";
import { useApp } from "../store";
import { Avatar } from "./ui";
import { ProfileMenu } from "./ProfileMenu";

const links = [
  { to: "/", label: "Feed" },
  { to: "/explore", label: "Explore" },
  { to: "/map", label: "Map" },
  { to: "/eat-out", label: "Food spots" },
  { to: "/dashboard", label: "My events" },
  { to: "/promote", label: "Promote" },
  { to: "/safety", label: "Safety" },
];

const moreLinks = [
  { to: "/help", label: "Help centre" },
  { to: "/feedback", label: "Feedback" },
  { to: "/safety", label: "Safety & trust" },
];

export function Nav() {
  const { mode, user, signIn } = useApp();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => currentTheme());
  const loc = useLocation();

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  };

  return (
    <header className="sticky top-0 z-[9000] border-b-[2.5px] border-ink bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="group flex items-center gap-2" onClick={() => setOpen(false)}>
          <motion.span
            whileHover={{ rotate: -8, scale: 1.06 }}
            className="grid h-10 w-10 place-items-center rounded-[14px] border-[2.5px] border-ink bg-lime font-display text-2xl font-extrabold"
            style={{ boxShadow: "3px 3px 0 var(--hard)" }}
          >
            a.
          </motion.span>
          <span className="hidden font-display text-2xl font-extrabold tracking-tight sm:block">
            adda<span className="text-hot">.</span>
          </span>
        </Link>

        <nav className="ml-3 hidden items-center gap-0.5 xl:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `relative rounded-full px-2.5 py-1.5 text-sm font-bold whitespace-nowrap transition ${
                  isActive ? "bg-slab text-lime" : "hover:bg-paper2"
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
          {user?.role === "admin" && (
            <NavLink
              to="/duck"
              title="Admin console and dashboard"
              className="ml-1 flex items-center gap-1 rounded-full border-2 border-ink bg-slab px-2.5 py-1.5 font-mono text-[11px] font-bold whitespace-nowrap text-lime"
              style={{ boxShadow: "3px 3px 0 var(--hard)" }}
            >
              ⚙ Admin
            </NavLink>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <motion.button
            whileTap={{ rotate: 35, scale: 0.85 }}
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-card text-base"
            style={{ boxShadow: "3px 3px 0 var(--hard)" }}
          >
            <motion.span
              key={theme}
              initial={{ rotate: -110, opacity: 0, scale: 0.5 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 15 }}
              className="block leading-none"
            >
              {theme === "dark" ? "🌙" : "☀️"}
            </motion.span>
          </motion.button>

          <Link to="/create" className="btn whitespace-nowrap bg-lime px-3 text-sm sm:px-4" onClick={() => setOpen(false)}>
            <span className="text-base leading-none">＋</span>
            <span className="hidden sm:inline">Create event</span>
            <span className="sm:hidden">Create</span>
          </Link>

          {mode !== "loading" &&
            (user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <ProfileMenu />
              </div>
            ) : (
              <button
                onClick={() => signIn(loc.pathname)}
                title="Sign in to create events, register and chat"
                className="btn hidden bg-card px-3.5 py-1.5 text-sm sm:flex"
              >
                🔑 Sign in
              </button>
            ))}

          {/* below lg there is no desktop nav, so the menu must stay visible */}
          <button
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-card text-lg xl:hidden"
            style={{ boxShadow: "3px 3px 0 var(--hard)" }}
            onClick={() => setOpen((o) => !o)}
            aria-label="Menu"
            aria-expanded={open}
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="overflow-hidden border-t-2 border-ink bg-paper px-4 py-3 xl:hidden"
        >
          <div className="flex flex-col gap-2">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setOpen(false)}
                className={`rounded-xl border-2 border-ink px-4 py-2.5 font-bold ${
                  loc.pathname === l.to ? "bg-slab text-lime" : "bg-card"
                }`}
              >
                {l.label}
              </Link>
            ))}
            {user?.role === "admin" && (
              <Link
                to="/duck"
                onClick={() => setOpen(false)}
                className="rounded-xl border-2 border-ink bg-slab px-4 py-2.5 font-bold text-lime"
              >
                ⚙ Admin console
              </Link>
            )}
            <div className="mt-1 grid grid-cols-3 gap-2">
              {moreLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setOpen(false)}
                  className="rounded-xl border-2 border-ink bg-card px-2 py-2 text-center text-xs font-bold"
                >
                  {l.label}
                </Link>
              ))}
            </div>
            <Link
              to="/help"
              onClick={() => setOpen(false)}
              className="mt-1 rounded-xl border-2 border-ink bg-card px-4 py-2 text-center text-xs font-bold"
            >
              New here? Start with the help centre →
            </Link>
            {mode !== "loading" &&
              (user ? (
                <ProfileMenu variant="panel" />
              ) : (
                <button
                  onClick={() => signIn(loc.pathname)}
                  className="rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-left font-bold"
                >
                  🔑 Sign in to create events, register &amp; chat
                </button>
              ))}
          </div>
        </motion.div>
      )}
    </header>
  );
}

export function Footer() {
  const { events, stats } = useApp();
  return (
    <footer className="relative mt-24 overflow-hidden border-t-[3px] border-ink bg-slab text-chalk">
      <div className="pointer-events-none absolute inset-0 opacity-25 dotgrid" />
      <div className="relative mx-auto grid max-w-[1280px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <span className="font-display text-6xl font-extrabold leading-none">
            adda<span className="text-lime">.</span>
          </span>
          <p className="mt-3 max-w-sm text-sm text-chalk/70">
            The hangout spot for Mohali, Chandigarh &amp; Panchkula. House parties, long drives,
            weekend plans and everything in between.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="sticker bg-lime text-ink">🚗 Tricity-wide</span>
            <span className="sticker bg-cyan text-ink">🎟️ {stats.joins} registrations</span>
          </div>
        </div>

        <div>
          <p className="label-mono mb-3 text-lime">Explore</p>
          <ul className="space-y-2 text-sm text-chalk/80">
            <li><Link className="hover:text-lime" to="/">Upcoming events</Link></li>
            <li><Link className="hover:text-lime" to="/explore">Explore events</Link></li>
            <li><Link className="hover:text-lime" to="/map">Event map</Link></li>
            <li><Link className="hover:text-lime" to="/create">Create an event</Link></li>
            <li><Link className="hover:text-lime" to="/eat-out">Restaurants &amp; food spots</Link></li>
            <li><Link className="hover:text-lime" to="/dashboard">Your events</Link></li>
            <li><Link className="hover:text-lime" to="/promote">Promote an event</Link></li>
          </ul>
        </div>

        <div>
          <p className="label-mono mb-3 text-lime">Trust &amp; support</p>
          <ul className="space-y-2 text-sm text-chalk/80">
            <li><Link className="hover:text-lime" to="/safety">Safety &amp; trust</Link></li>
            <li><Link className="hover:text-lime" to="/safety">Report an incident</Link></li>
            <li><Link className="hover:text-lime" to="/help">Help centre &amp; FAQs</Link></li>
            <li><Link className="hover:text-lime" to="/feedback">Feedback</Link></li>
            <li>
              <a className="hover:text-lime" href="mailto:support@adda.in">support@adda.in</a>
            </li>
            <li>
              <button type="button" onClick={reopenConsent} className="hover:text-lime">
                Cookie choices
              </button>
            </li>
            <li>
              <a className="hover:text-lime" href="tel:112">Emergency: 112</a>
            </li>
            <li className="flex items-center gap-2 pt-2">
              <Avatar initials="AD" color="#CBFF3D" size={26} /> built in the Tricity 💛
            </li>
          </ul>
        </div>
      </div>
      <div className="relative border-t border-paper/15 px-4 py-4 text-center font-mono text-[11px] leading-relaxed text-chalk/75">
        early pilot · {events.filter((e) => e.status !== "cancelled").length} live events · paid
        placements are marked as promoted · map routes are suggested previews, not live tracking ·
        map data © OpenStreetMap contributors · Google Maps
      </div>
    </footer>
  );
}
