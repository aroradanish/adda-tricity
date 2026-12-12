import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  OPEN_CONSENT_EVENT,
  applyConsent,
  readConsent,
  saveConsent,
  type ConsentChoice,
} from "../consent";

/** First-visit consent card. It asks only for analytics; the site's own
    storage (theme, saved plans, sign-in) is needed to work at all. */
export function CookieBanner() {
  const [open, setOpen] = useState(() => readConsent() === null);

  useEffect(() => {
    /* a stored "accept" must still reach Google on this page load */
    const stored = readConsent();
    if (stored) applyConsent(stored);

    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, []);

  const pick = (choice: ConsentChoice) => {
    saveConsent(choice);
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie choices"
      className="fixed bottom-3 left-3 z-[9998] w-[calc(100%-1.5rem)] rounded-[20px] border-[2.5px] border-ink bg-card p-4 sm:right-auto sm:w-[380px]"
      style={{ boxShadow: "5px 5px 0 var(--hard)" }}
    >
      <p className="label-mono text-violet">🍪 cookies &amp; storage</p>
      <p className="mt-1 font-display text-lg font-extrabold leading-tight">
        Your call on the extras
      </p>
      <p className="mt-1.5 text-sm leading-snug text-inksoft">
        We keep your theme, your saved plans and your sign-in on this device so the site works.
        Analytics stays off until you say yes. Location is asked only when you tap a{" "}
        <b className="text-ink">use my location</b> button.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => pick("all")} className="btn bg-lime px-4 py-1.5 text-sm">
          Accept all
        </button>
        <button
          type="button"
          onClick={() => pick("essential")}
          className="btn bg-paper px-4 py-1.5 text-sm"
        >
          Essential only
        </button>
        <Link to="/safety" className="btn bg-card px-3 py-1.5 text-xs">
          What we store →
        </Link>
      </div>
    </div>
  );
}
