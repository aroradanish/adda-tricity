/* Cookie and storage choice. Analytics stays off until the visitor accepts.
   Everything the app itself needs — theme, saved plans, sign-in — runs on the
   "essential" setting, so rejecting never breaks the site. */

const KEY = "adda-consent";

export type ConsentChoice = "all" | "essential";

export const CONSENT_EVENT = "adda:consent-change";
export const OPEN_CONSENT_EVENT = "adda:consent-open";

type Gtag = (...args: unknown[]) => void;

export function readConsent(): ConsentChoice | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "all" || value === "essential" ? value : null;
  } catch {
    return null;
  }
}

/** True only when the visitor chose "accept all". */
export function analyticsAllowed(): boolean {
  return readConsent() === "all";
}

/* Google Consent Mode: deny by default in the Worker, update it here. */
export function applyConsent(choice: ConsentChoice): void {
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (typeof gtag !== "function") return;
  gtag("consent", "update", {
    analytics_storage: choice === "all" ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
}

export function saveConsent(choice: ConsentChoice): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* storage blocked — the choice lasts for this visit only */
  }
  applyConsent(choice);
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }));
}

/** Show the banner again, e.g. from the footer "cookie choices" link. */
export function reopenConsent(): void {
  window.dispatchEvent(new CustomEvent(OPEN_CONSENT_EVENT));
}
