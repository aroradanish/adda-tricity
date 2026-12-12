import type { CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { catOf, fmtDate, priceLabel, type AppEvent, type PromoTier } from "../data";
import { trackEvent } from "../api";
import { useApp } from "../store";
import { Avatar, LivePill, Tilt } from "./ui";

/* neon outline per boost tier — the card glow matches what was bought */
const PROMO_NEON: Record<PromoTier, string> = {
  spotlight: "#CBFF3D",
  trending: "#FF2E86",
  hero: "#2FE6E6",
};

export function JoinButton({
  event,
  big = false,
  className = "",
}: {
  event: AppEvent;
  big?: boolean;
  className?: string;
}) {
  const { joined, join, leave } = useApp();
  const isIn = joined.includes(event.id);
  const full = event.attendees >= event.capacity && !isIn;
  const closed = event.status === "cancelled" || event.status === "completed";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isIn) leave(event.id);
        else {
          trackEvent(event.id, "register_click");
          join(event.id, e.clientX, e.clientY);
        }
      }}
      className={`btn ${big ? "btn-lg" : "px-4 py-2 text-sm"} ${
        isIn ? "bg-lime text-ink" : "bg-slab text-lime"
      } disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      disabled={full || closed}
    >
      {closed
        ? event.status === "cancelled"
          ? "Cancelled"
          : "Event ended"
        : full
          ? "Full ✗"
          : isIn
            ? "✓ Registered"
            : "Register →"}
    </button>
  );
}

export function EventCard({
  event,
  active = false,
  stats = true,
  onHover,
}: {
  event: AppEvent;
  active?: boolean;
  /** reactions + attendance counts — off for the trending rail */
  stats?: boolean;
  onHover?: (id: string | null) => void;
}) {
  const nav = useNavigate();
  const cat = catOf(event.category);
  const pct = Math.round((event.attendees / event.capacity) * 100);
  const promoted = !!event.promotion;
  const neon = event.promotion ? PROMO_NEON[event.promotion.tier] : null;

  return (
    <Tilt className="h-full">
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          trackEvent(event.id, "click");
          nav(`/events/${event.id}`);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            trackEvent(event.id, "click");
            nav(`/events/${event.id}`);
          }
        }}
        onMouseEnter={() => onHover?.(event.id)}
        onMouseLeave={() => onHover?.(null)}
        className={`group flex h-full cursor-pointer flex-col overflow-hidden rounded-[22px] bg-card transition-all duration-200 ${
          active
            ? "border-[3px] border-violet shadow-[6px_6px_0_0_#6C2BFF]"
            : promoted
              ? "card-promo"
              : "border-[2.5px] border-ink shadow-[5px_5px_0_0_var(--hard)] hover:shadow-[8px_8px_0_0_var(--hard)]"
        }`}
        style={
          promoted && neon
            ? ({ "--promo-neon": neon, "--promo-glow": `${neon}99` } as CSSProperties)
            : undefined
        }
      >
        {/* poster */}
        <div
          className="anim-gradient relative h-36 shrink-0 overflow-hidden sm:h-40"
          style={{ backgroundImage: `linear-gradient(135deg, ${event.gradient[0]}, ${event.gradient[1]})` }}
        >
          <div className="absolute inset-0 hatch opacity-35" />
          {event.cover && (
            <>
              <img
                src={event.cover}
                alt=""
                loading="lazy"
                decoding="async"
                width={800}
                height={450}
                className="absolute inset-0 h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-ink/5 to-transparent" />
            </>
          )}
          {!event.cover && (
            <span
              className="absolute -right-3 -bottom-5 select-none text-[86px] leading-none drop-shadow-[4px_4px_0_rgba(22,18,31,.45)] transition-transform duration-300 group-hover:-translate-y-2 group-hover:-rotate-6 sm:text-[104px]"
              aria-hidden
            >
              {event.emoji}
            </span>
          )}

          <span
            className="sticker on-bright absolute top-2.5 left-2.5 text-[11px]"
            style={{ background: cat.color }}
          >
            {cat.emoji} {event.category}
          </span>

          <span className="sticker absolute top-2.5 right-2.5 bg-card text-[11px]">
            {priceLabel(event.price)}
          </span>

          {event.live && (
            <span className="absolute bottom-2.5 left-2.5">
              <LivePill />
            </span>
          )}

          <span className="sticker absolute right-2.5 bottom-2.5 bg-paper text-[10px]">
            {fmtDate(event.startsAt)}
          </span>
        </div>

        {/* body */}
        <div className="flex flex-1 flex-col gap-2.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg leading-[1.05] font-extrabold transition-colors group-hover:text-violet sm:text-xl">
              {event.title}
            </h3>
            {stats && (
              <span className="mt-0.5 shrink-0 rounded-full border-2 border-ink bg-paper px-2 py-0.5 font-mono text-[10px] font-bold">
                ❤️ {event.reactions}
              </span>
            )}
          </div>

          <p className="line-clamp-2 text-sm leading-snug text-inksoft">{event.blurb}</p>

          <div className="flex flex-wrap gap-1.5">
            {event.vibes.slice(0, 3).map((v) => (
              <span key={v} className="rounded-full border border-ink/30 bg-paper2 px-2 py-0.5 font-mono text-[10px]">
                {v}
              </span>
            ))}
          </div>

          <div className="mt-auto flex items-center justify-between gap-3 border-t-2 border-dashed border-ink/25 pt-3">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar initials={event.host.initials} color={event.host.color} size={32} />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">
                  {event.host.name} {event.host.verified && <span className="text-violet">✓</span>}
                </p>
                {stats && (
                  <div className="flex items-center gap-1.5">
                    <div className="h-1.5 w-14 overflow-hidden rounded-full border border-ink/40 bg-paper2">
                      <div className="h-full bg-hot" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-mono text-[10px] text-inksoft">
                      {event.attendees}/{event.capacity}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <JoinButton event={event} />
          </div>
        </div>
      </div>
    </Tilt>
  );
}