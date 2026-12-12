import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { connectRealtime as connectRealtimeRaw } from "../../freebuff-realtime/browser.js";
import { api, type ChatMessage } from "../api";
import { bearerToken } from "../firebase";
import { useApp } from "../store";
import { inkOn } from "./ui";

interface RealtimeMessage {
  type?: string;
  event?: string;
  data?: ChatMessage | { id?: number; event_id?: string; body?: string };
  members?: unknown[];
}

const connectRealtime = connectRealtimeRaw as unknown as (opts: {
  room: string;
  onMessage: (m: RealtimeMessage) => void;
  onStatus: (s: string) => void;
  headers?: () => Promise<Record<string, string>>;
}) => { close: () => void };

/* The realtime helper posts to /api/realtime/ticket without any auth of its
   own — hand it the current Firebase ID token so the Worker can verify who
   is asking (and re-hand a fresh one on every ticket renewal). */
const authHeaders = async (): Promise<Record<string, string>> => {
  const token = await bearerToken().catch(() => null);
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const STATUS_LABEL: Record<string, string> = {
  connected: "live now",
  connecting: "connecting…",
  disconnected: "reconnecting…",
  unauthorized: "sign-in required",
  closed: "offline",
  locked: "locked",
  local: "local demo",
};

export function EventChat({ eventId, unlocked }: { eventId: string; unlocked: boolean }) {
  const { mode, user, events, pushToast, signIn } = useApp();
  const isHost = !!events.find((e) => e.id === eventId)?.owned || user?.role === "admin";
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<string>("connecting");
  const [text, setText] = useState("");
  const [here, setHere] = useState(0);
  /* The store marks you as joined optimistically, so the very first chat fetch
     can beat the server's join row and come back 403. Re-run a couple of times
     (bounded) instead of locking the panel until a reload. */
  const [retry, setRetry] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  /* server: history + realtime room (room = event:<id>, membership required) */
  useEffect(() => {
    if (mode !== "server") {
      setStatus("local");
      return;
    }
    if (!unlocked) {
      setStatus("locked");
      return;
    }
    let dead = false;
    setStatus("connecting");

    const loadHistory = async () => {
      const res = await api<{ messages: ChatMessage[] }>(`/api/events/${eventId}/messages`);
      if (dead) return;
      if (res.status === 200 && res.data) setMessages(res.data.messages);
      else if (res.status === 403) {
        if (unlocked && retry < 3) {
          window.setTimeout(() => {
            if (!dead) setRetry((r) => r + 1);
          }, 1200);
        } else setStatus("locked");
      } else if (res.status === 401) setStatus("unauthorized");
    };
    void loadHistory();

    const conn = connectRealtime({
      room: `event:${eventId}`,
      headers: authHeaders,
      onStatus: (s: string) => {
        if (!dead) setStatus((prev) => (prev === "locked" ? prev : s));
      },
      onMessage: (m: RealtimeMessage) => {
        if (dead) return;
        if (m.type === "ready") void loadHistory(); // snapshot recovery on (re)connect
        if (m.type === "broadcast" && m.event === "message" && m.data) {
          const msg = m.data as ChatMessage;
          if (typeof msg.id === "number") {
            setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg].slice(-80)));
          }
        }
        /* a moderator redacted a comment elsewhere — swap the body in place */
        if (m.type === "broadcast" && m.event === "delete" && m.data) {
          const patch = m.data as { id?: number; body?: string };
          const { id: pid, body: pbody } = patch;
          if (typeof pid === "number" && typeof pbody === "string") {
            setMessages((prev) => prev.map((x) => (x.id === pid ? { ...x, body: pbody } : x)));
          }
        }
        if (m.type === "presence" && Array.isArray(m.members)) setHere(m.members.length);
      },
    });

    return () => {
      dead = true;
      try {
        conn.close();
      } catch {
        /* already closed */
      }
    };
  }, [eventId, unlocked, mode, retry]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim().slice(0, 400);
    if (!body) return;
    setText("");

    if (mode !== "server") {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          event_id: eventId,
          user_sub: "you",
          author_name: "You",
          author_color: "#CBFF3D",
          body,
          created_at: new Date().toISOString(),
        },
      ]);
      return;
    }

    if (!user) {
      pushToast({ emoji: "🔐", title: "Sign in to chat", sub: "Taking you to sign-in…", color: "#2FE6E6" });
      window.setTimeout(() => signIn(window.location.pathname), 800);
      return;
    }

    const res = await api<{ message: ChatMessage }>(`/api/events/${eventId}/messages`, {
      method: "POST",
      body: { body },
    });
    if (res.status === 201 && res.data) {
      const msg = res.data.message;
      setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg].slice(-80)));
    } else if (res.status === 403) {
      setStatus("locked");
      pushToast({ emoji: "🔒", title: "Register to open the chat", sub: res.error, color: "#FFC53D" });
    } else if (res.status === 401) {
      setStatus("unauthorized");
      pushToast({ emoji: "🔐", title: "Sign in to chat", sub: "adda sign-in required", color: "#2FE6E6" });
    } else {
      pushToast({ emoji: "😵", title: "Message not sent", sub: res.error ?? "Try again", color: "#FF2E86" });
    }
  };

  /* moderation: report a message or (as the organiser) remove it */
  const moderate = async (m: ChatMessage, action: "report" | "delete") => {
    if (mode !== "server") return;
    if (action === "report" && !window.confirm("Report this message to the organiser and adda moderators?")) return;
    if (action === "delete" && !window.confirm("Remove this message for everyone?")) return;
    const res = await api(`/api/events/${eventId}/messages/${m.id}/${action}`, { method: "POST" });
    if (res.status === 200 || res.status === 201) {
      if (action === "delete") {
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, body: "[removed by the organiser]" } : x)));
      }
      pushToast({
        emoji: "🛡️",
        title: action === "report" ? "Message reported" : "Message removed",
        sub: action === "report" ? "Moderators can see it now" : "Everyone sees it as removed",
        color: "#2FE6E6",
      });
    } else {
      pushToast({ emoji: "😵", title: "That didn't work", sub: res.error ?? "Try again", color: "#FF2E86" });
    }
  };

  const locked = status === "locked" || (mode === "server" && !unlocked);
  const dotColor =
    status === "connected" ? "#CBFF3D" : status === "locked" ? "#FFC53D" : status === "unauthorized" ? "#FF4FD8" : "#FF7A1A";

  return (
    <div className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-card shadow-[5px_5px_0_0_var(--hard)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-slab px-4 py-3 text-chalk">
        <span className="flex items-center gap-2">
          <span className="text-lg">💬</span>
          <span className="font-display font-extrabold">Event chat</span>
          <span className="flex items-center gap-1.5 rounded-full border border-paper/30 px-2 py-0.5 font-mono text-[10px] uppercase">
            <span className="h-2 w-2 rounded-full" style={{ background: dotColor }} />
            {STATUS_LABEL[status] ?? status}
          </span>
        </span>
        <span className="font-mono text-[11px] text-lime">
          {here > 0 ? `${here} here now` : locked ? "members only" : "join to enter"}
        </span>
      </div>

      {locked ? (
        <div className="px-5 py-8 text-center">
          <p className="font-display text-3xl">🔒</p>
          <p className="mt-2 font-display text-xl font-extrabold">Chat is for registered attendees</p>
          <p className="mt-1 text-sm text-inksoft">
            Register for this event to coordinate meeting points, playlists and everything else.
          </p>
        </div>
      ) : (
        <>
          <div ref={listRef} className="thin-scroll h-64 space-y-3 overflow-y-auto bg-paper px-4 py-4">
            <AnimatePresence initial={false}>
              {messages.map((m) => {
                const mine = user ? m.user_sub === user.sub : m.user_sub === "you";
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 320, damping: 26 }}
                    className={`flex gap-2.5 ${mine ? "flex-row-reverse" : ""}`}
                  >
                    <span
                      className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink font-mono text-[10px] font-bold"
                      style={{ background: m.author_color, color: inkOn(m.author_color) }}
                    >
                      {m.author_name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className={`max-w-[78%] ${mine ? "text-right" : ""}`}>
                      <p className="label-mono text-inksoft">
                        {m.author_name} · {new Date(m.created_at.endsWith("Z") ? m.created_at : m.created_at + "Z").toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                      </p>
                      <p
                        className={`mt-1 inline-block rounded-2xl border-2 border-ink px-3 py-2 text-sm leading-snug break-words ${
                          mine ? "bg-lime" : "bg-card"
                        }`}
                        style={{ boxShadow: "2px 2px 0 var(--hard)" }}
                      >
                        {m.body}
                      </p>
                      {!mine && mode === "server" && m.id > 0 && (
                        <p className={`mt-1 flex gap-3 font-mono text-[10px] text-inksoft ${mine ? "justify-end" : ""}`}>
                          <button type="button" className="hover:text-violet" onClick={() => void moderate(m, "report")}>
                            report
                          </button>
                          {isHost && (
                            <button type="button" className="hover:text-hot" onClick={() => void moderate(m, "delete")}>
                              remove
                            </button>
                          )}
                        </p>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {messages.length === 0 && (
              <p className="mt-10 text-center font-mono text-xs text-inksoft">
                {status === "connecting" ? "loading the thread…" : "no messages yet — say hi 👋"}
              </p>
            )}
          </div>

          <form onSubmit={send} className="flex gap-2 border-t-2 border-ink bg-card p-3">
            <input
              className="input flex-1"
              placeholder={user ? "message the squad…" : "sign in to send…"}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={400}
            />
            <button type="submit" className="btn bg-lime px-4 text-sm" disabled={!text.trim()}>
              Send ↑
            </button>
          </form>
        </>
      )}
    </div>
  );
}