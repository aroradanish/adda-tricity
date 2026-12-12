import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { HeroBanner as Banner } from "../api";

const KIND: Record<string, { label: string; emoji: string; colors: [string, string] }> = {
  sale: { label: "sale", emoji: "🏷️", colors: ["#FF2E86", "#FF7A1A"] },
  occasion: { label: "occasion", emoji: "🎉", colors: ["#FFC53D", "#FF4FD8"] },
  festival: { label: "festival", emoji: "🪔", colors: ["#6C2BFF", "#FF2E86"] },
  notice: { label: "announcement", emoji: "📣", colors: ["#2FE6E6", "#CBFF3D"] },
};

const kindOf = (k: string) => KIND[k] ?? KIND.sale!;

const endsLabel = (stamp: string) => {
  const d = new Date(stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const pad = (n: number) => String(n).padStart(2, "0");

const ROTATE_MS = 8000;

/* The hero's right-hand promotion panel: a full-bleed picture with the
   sponsored details laid over a dark scrim, and dots + pause in the corner.
   Colours come from the site palette and the banner's own kind. */
export function HeroBanner({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (banners.length < 2 || paused || reduced) return;
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % banners.length), ROTATE_MS);
    return () => window.clearTimeout(t);
  }, [index, banners.length, paused, reduced]);

  useEffect(() => {
    setIndex((i) => (banners.length ? i % banners.length : 0));
  }, [banners.length]);

  if (!banners.length) {
    return (
      <div
        className="hero-slot relative flex h-full min-h-[360px] w-full flex-col justify-center overflow-hidden p-6 sm:p-8"
      >
        <div className="pointer-events-none absolute inset-0 hatch opacity-20" />
        <span aria-hidden className="anim-float pointer-events-none absolute top-6 right-8 text-5xl">
          📅
        </span>
        <span
          aria-hidden
          className="anim-float pointer-events-none absolute bottom-10 right-24 text-4xl"
          style={{ animationDelay: "1.2s" }}
        >
          📍
        </span>
        <div className="relative">
          <span className="sticker bg-sun text-ink">★ banner space</span>
          <p className="mt-4 max-w-[18ch] font-display text-3xl leading-[1.05] font-extrabold">
            Your sale, festival or occasion goes here.
          </p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-inksoft">
            The biggest spot on the Tricity board. Banners are published by admins, not by the
            algorithm.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/duck" className="btn bg-lime px-4 py-2 text-sm">
              Admins: add a banner →
            </Link>
            <Link to="/promote" className="btn bg-card px-4 py-2 text-sm">
              Promote an event
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const n = banners.length;
  const current = ((index % n) + n) % n;
  const banner = banners[current]!;
  const meta = kindOf(banner.kind);
  const [a, b] = meta.colors;
  const external = /^https:\/\//i.test(banner.cta_url);
  const multiple = n > 1;

  const go = (step: number) => setIndex((i) => (i + step + n) % n);

  const cta = external ? (
    <a
      href={banner.cta_url}
      target="_blank"
      rel="noopener noreferrer"
      className="btn bg-lime px-4 py-2 text-xs text-ink"
    >
      {banner.cta_label} ↗
    </a>
  ) : (
    <Link to={banner.cta_url} className="btn bg-lime px-4 py-2 text-xs text-ink">
      {banner.cta_label} →
    </Link>
  );

  return (
    <div className="relative h-full min-h-[360px] w-full overflow-hidden bg-slab">
      <AnimatePresence initial={false}>
        <motion.div
          key={banner.id}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          {banner.image ? (
            <div className="absolute inset-0">
              {/* kind gradient shows through if the upload is missing */}
              <div
                className="absolute inset-0"
                style={{ backgroundImage: `linear-gradient(135deg, ${a}, ${b})` }}
              />
              <img
                src={banner.image}
                alt={banner.title}
                className="relative h-full w-full object-cover object-center"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
          ) : (
            <div
              className="relative h-full w-full"
              style={{ backgroundImage: `linear-gradient(135deg, ${a}, ${b})` }}
            >
              <div className="absolute inset-0 hatch opacity-25" />
              <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[110px] leading-none drop-shadow-[5px_5px_0_rgba(22,18,31,.35)]">
                {meta.emoji}
              </span>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* scrim so the details stay readable over any picture */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to top, rgba(10,8,19,.95) 0%, rgba(10,8,19,.82) 34%, rgba(10,8,19,.5) 58%, rgba(10,8,19,.18) 78%, rgba(10,8,19,0) 100%)",
        }}
      />

      {/* top badges */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-sun px-2.5 py-1 font-mono text-[10px] font-bold tracking-widest text-ink uppercase shadow-[2px_2px_0_0_var(--hard)]">
          ✦ sponsored
        </span>
        {multiple && (
          <span className="rounded-full border-2 border-ink bg-card px-2.5 py-1 font-mono text-[10px] font-bold tabular-nums text-ink shadow-[2px_2px_0_0_var(--hard)]">
            {pad(current + 1)} / {pad(n)}
          </span>
        )}
      </div>

      {/* details */}
      <div className="absolute inset-x-0 bottom-0 p-5 pb-16 sm:p-6 sm:pb-16">
        <span className="label-mono text-lime">
          {meta.emoji} {meta.label}
          {banner.ends_at && ` · ends ${endsLabel(banner.ends_at)}`}
        </span>
        <p className="mt-1.5 line-clamp-2 max-w-[24ch] font-display text-2xl leading-[1.02] font-extrabold text-chalk drop-shadow-[2px_2px_0_rgba(10,8,19,.55)] sm:text-3xl">
          {banner.title}
        </p>
        {banner.subtitle && (
          <p className="mt-1.5 line-clamp-2 max-w-[36ch] text-sm leading-snug text-chalk/75">
            {banner.subtitle}
          </p>
        )}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">{cta}</div>
      </div>

      {/* arrows */}
      {multiple && (
        <>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous banner"
            className="absolute top-1/2 left-3 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border-2 border-ink bg-card text-sm shadow-[3px_3px_0_0_var(--hard)] transition active:translate-y-[calc(-50%+2px)] focus-visible:opacity-100 sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next banner"
            className="absolute top-1/2 right-3 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border-2 border-ink bg-card text-sm shadow-[3px_3px_0_0_var(--hard)] transition active:translate-y-[calc(-50%+2px)] focus-visible:opacity-100 sm:grid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            →
          </button>
        </>
      )}

      {/* dots · pause */}
      {multiple && (
        <div className="absolute inset-x-0 bottom-4 flex items-center justify-between gap-3 px-5 sm:px-6">
          <div className="flex items-center gap-1.5">
            {banners.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show banner ${i + 1} of ${n}`}
                aria-current={i === current ? "true" : undefined}
                className={`h-2.5 rounded-full border-2 border-chalk/60 transition-all ${
                  i === current ? "w-6 border-lime bg-lime" : "w-2.5 bg-chalk/25 hover:bg-chalk/50"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play the banner rotation" : "Pause the banner rotation"}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-card font-mono text-[9px] shadow-[3px_3px_0_0_var(--hard)] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
          >
            {paused ? "▶" : "❚❚"}
          </button>
        </div>
      )}
    </div>
  );
}
