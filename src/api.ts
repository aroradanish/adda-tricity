import { bearerToken } from "./firebase";
import type { AppEvent, PromoTier } from "./data";

export interface SessionUser {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
  role?: "user" | "admin";
  verifiedStatus?: "none" | "pending" | "verified" | "rejected";
}

export interface ChatMessage {
  id: number;
  event_id: string;
  user_sub: string;
  author_name: string;
  author_color: string;
  body: string;
  created_at: string;
}

export interface Bootstrap {
  events: AppEvent[];
  user: SessionUser | null;
  joined: string[];
  stats?: { events: number; joins: number; joinsThisWeek: number; featured: number };
}

export interface HeroBanner {
  id: string;
  kind: "sale" | "occasion" | "festival" | "notice" | string;
  title: string;
  subtitle: string;
  cta_label: string;
  cta_url: string;
  /** uploaded /uploads/… picture or an https image link */
  image?: string | null;
  /** custom picture size in px; 0 = let the slot decide */
  image_w?: number | null;
  image_h?: number | null;
  active?: number;
  ends_at?: string | null;
  created_at?: string;
}

export interface ApiResult<T> {
  status: number;
  data?: T;
  error?: string;
}

export async function api<T = unknown>(
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown; token?: string | null },
): Promise<ApiResult<T>> {
  try {
    /* init.token lets a caller retry with a token it just refreshed */
    const token = init?.token !== undefined ? init.token : await bearerToken().catch(() => null);
    const headers: Record<string, string> = {};
    if (init?.body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(path, {
      method: init?.method ?? "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    return { status: res.status, data: data ?? undefined, error: data?.error };
  } catch {
    return { status: 0, error: "network" };
  }
}

export const signInUrl = (returnTo: string) =>
  `/auth/freebuff/signin?returnTo=${encodeURIComponent(returnTo)}`;

/** Ends the worker-side cookie session (one-tap sign-in) without navigating.
    Firebase lives in the browser; this session lives in an HttpOnly cookie, so
    a plain Firebase sign-out leaves it alive. */
export async function endCookieSession(): Promise<void> {
  try {
    await fetch("/auth/freebuff/signout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ returnTo: "/" }).toString(),
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    /* offline: the cookie expires on its own */
  }
}

export const boostTierOf = (e: AppEvent): PromoTier | null => e.promotion?.tier ?? null;

/* ---- real reach tracking: one fire-and-forget call per event ---- */
export type TrackKind = "view" | "click" | "register_click";

export function trackEvent(eventId: string, kind: TrackKind): void {
  void api(`/api/events/${eventId}/track`, { method: "POST", body: { kind } });
}

/** A page view counts once per browser session, so reloads do not inflate it. */
export function trackEventView(eventId: string): void {
  const key = `adda:viewed:${eventId}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* private mode: still send the view */
  }
  trackEvent(eventId, "view");
}