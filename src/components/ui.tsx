import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PromoTier } from "../data";
import { useApp } from "../store";

/* ---------------- marquee ---------------- */
export function Marquee({
  children,
  slow = false,
  reverse = false,
  className = "",
}: {
  children: ReactNode;
  slow?: boolean;
  reverse?: boolean;
  className?: string;
}) {
  return (
    <div className={`overflow-hidden ${className}`}>
      <div
        className={`flex w-max ${slow ? "anim-marquee-slow" : "anim-marquee"}`}
        style={reverse ? { animationDirection: "reverse" } : undefined}
      >
        {[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-8 pr-8" aria-hidden={i === 1}>
            {children}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- animated counter ---------------- */
export function Counter({
  to,
  dur = 1500,
  prefix = "",
  suffix = "",
}: {
  to: number;
  dur?: number;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [val, setVal] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || started.current) return;
        started.current = true;
        const t0 = performance.now();
        const step = (t: number) => {
          const p = Math.min(1, (t - t0) / dur);
          setVal(Math.round(to * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [to, dur]);

  return (
    <span ref={ref}>
      {prefix}
      {val.toLocaleString("en-IN")}
      {suffix}
    </span>
  );
}

/* ---------------- scroll reveal ---------------- */
export function Reveal({
  children,
  delay = 0,
  y = 26,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/* ---------------- tilt on hover ---------------- */
export function Tilt({
  children,
  className = "",
  max = 6,
}: {
  children: ReactNode;
  className?: string;
  max?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const move = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${-py * max}deg) rotateY(${px * max}deg) translateY(-4px)`;
  };

  const reset = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <div
      ref={ref}
      className={className}
      onMouseMove={move}
      onMouseLeave={reset}
      style={{ transition: "transform 0.25s ease", transformStyle: "preserve-3d" }}
    >
      {children}
    </div>
  );
}

/* ---------------- cursor: sparkle trail ---------------- */
const SPARK_GLYPHS = ["✦", "★", "●", "♪", "✿", "❋", "✧", "◆"];
const SPARK_EMOJI = ["⚡", "💛", "🫧", "🎉", "✨"];
const SPARK_COLORS = ["#CBFF3D", "#FF4FD8", "#6C2BFF", "#2FE6E6", "#FFC53D", "#FF2E86"];

interface Spark {
  id: number;
  x: number;
  y: number;
  c: string;
  s: number;
  g: string;
  rot: number;
  dur: number;
}

export function SparkleTrail() {
  const [sparks, setSparks] = useState<Spark[]>([]);
  const last = useRef(0);
  const seq = useRef(0);
  const timers = useRef<number[]>([]);

  const spawn = (x: number, y: number) => {
    const id = seq.current++;
    const ang = Math.random() * Math.PI * 2;
    const spread = 6 + Math.random() * 14;
    const spark: Spark = {
      id,
      x: x + Math.cos(ang) * spread,
      y: y + Math.sin(ang) * spread,
      c: SPARK_COLORS[id % SPARK_COLORS.length],
      s: 11 + Math.random() * 13,
      g: id % 9 === 0 ? SPARK_EMOJI[((id / 9) | 0) % SPARK_EMOJI.length] : SPARK_GLYPHS[id % SPARK_GLYPHS.length],
      rot: Math.random() * 140 - 70,
      dur: 0.72,
    };
    setSparks((prev) => [...prev.slice(-40), spark]);
    const t = window.setTimeout(
      () => setSparks((prev) => prev.filter((s) => s.id !== id)),
      780,
    );
    timers.current.push(t);
  };

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const onMove = (e: MouseEvent) => {
      if (reduced) return;
      const now = performance.now();
      if (now - last.current < 70) return;
      last.current = now;
      spawn(e.clientX, e.clientY);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[9997]" aria-hidden>
      {/* sparkles */}
      {sparks.map((s) => (
        <span
          key={s.id}
          style={{
            position: "absolute",
            left: s.x,
            top: s.y,
            fontSize: s.s,
            color: s.c,
            animation: `sparklePop ${s.dur}s ease-out forwards`,
            transform: `translate(-50%, -50%) rotate(${s.rot}deg)`,
            textShadow: "1px 1px 0 rgba(22,18,31,.35)",
          }}
        >
          {s.g}
        </span>
      ))}
    </div>
  );
}

/* ---------------- confetti burst ---------------- */
const CONFETTI = ["#CBFF3D", "#FF4FD8", "#6C2BFF", "#2FE6E6", "#FFC53D", "#FF2E86", "#FF7A1A"];

export function ConfettiOverlay() {
  const { burst } = useApp();
  const pieces = useMemo(() => {
    if (!burst) return [];
    return Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2 + Math.random();
      const d = 90 + Math.random() * 170;
      return {
        id: i,
        dx: Math.cos(a) * d,
        dy: Math.sin(a) * d - 60,
        rot: Math.random() * 720 - 360,
        c: CONFETTI[i % CONFETTI.length],
        w: 7 + Math.random() * 8,
        h: 9 + Math.random() * 10,
        r: Math.random() > 0.55,
      };
    });
  }, [burst]);

  if (!burst) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[10001]" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: burst.x, y: burst.y, opacity: 1, scale: 1, rotate: 0 }}
          animate={{ x: burst.x + p.dx, y: burst.y + p.dy, opacity: 0, scale: 0.5, rotate: p.rot }}
          transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            width: p.w,
            height: p.h,
            background: p.c,
            border: "1.5px solid #16121F",
            borderRadius: p.r ? "50%" : "2px",
          }}
        />
      ))}
    </div>
  );
}

/* ---------------- toasts ---------------- */
export function ToastStack() {
  const { toasts } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-[10002] flex w-[min(330px,calc(100vw-2rem))] flex-col gap-3">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, x: -40, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -30, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="brutal flex items-start gap-3 rounded-2xl bg-card px-3.5 py-3"
          >
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink text-lg"
              style={{ background: t.color ?? "#CBFF3D" }}
            >
              {t.emoji}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-snug">{t.title}</p>
              {t.sub && <p className="truncate text-xs text-inksoft">{t.sub}</p>}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- section heading ---------------- */
export function SectionHead({
  kicker,
  title,
  sub,
  align = "left",
  color = "var(--color-ink)",
}: {
  kicker: string;
  title: ReactNode;
  sub?: string;
  align?: "left" | "center";
  color?: string;
}) {
  return (
    <div className={`mb-8 ${align === "center" ? "text-center" : ""}`}>
      <span
        className="label-mono mb-3 inline-block -rotate-2 rounded-full border-2 border-ink bg-card px-3 py-1 font-bold"
        style={{ boxShadow: "3px 3px 0 var(--hard)" }}
      >
        {kicker}
      </span>
      <h2 className="font-display text-4xl leading-[0.95] font-extrabold sm:text-5xl" style={{ color }}>
        {title}
      </h2>
      {sub && <p className={`mt-3 max-w-xl text-inksoft ${align === "center" ? "mx-auto" : ""}`}>{sub}</p>}
    </div>
  );
}

/* ---------------- promoted badge ---------------- */
export function PromoBadge({ tier, small = false }: { tier: PromoTier; small?: boolean }) {
  const label =
    tier === "hero"
      ? "PROMOTED · HERO"
      : tier === "trending"
        ? "PROMOTED · 7 DAYS"
        : "PROMOTED · 24H";
  const bg =
    tier === "hero"
      ? "linear-gradient(90deg,#6C2BFF,#FF4FD8,#6C2BFF)"
      : tier === "trending"
        ? "linear-gradient(90deg,#FF2E86,#FFC53D,#FF2E86)"
        : "linear-gradient(90deg,#CBFF3D,#2FE6E6,#CBFF3D)";
  return (
    <span
      className={`anim-shimmer label-mono inline-flex items-center gap-1 rounded-full border-2 border-ink font-bold text-white ${small ? "px-2 py-0.5 text-[9px]" : "px-2.5 py-1 text-[10px]"}`}
      style={{ backgroundImage: bg, textShadow: "1px 1px 0 rgba(22,18,31,.8)" }}
    >
      ✦ {label}
    </span>
  );
}

/* ---------------- avatar ---------------- */
/* perceived luminance — bright fills get dark letters, deep fills get white */
const lum = (hex: string) => {
  const v = hex.replace("#", "");
  const n = v.length === 3 ? v.split("").map((c) => c + c).join("") : v;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) || 0);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};

/** readable letter colour for text sitting on an arbitrary fill */
export const inkOn = (hex: string) => (lum(hex) >= 110 ? "#16121F" : "#fff");

export function Avatar({
  initials,
  color,
  size = 34,
}: {
  initials: string;
  color: string;
  size?: number;
}) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border-2 border-ink font-mono font-bold"
      style={{
        width: size,
        height: size,
        background: color,
        color: inkOn(color),
        fontSize: size * 0.3,
      }}
      title={initials}
    >
      {initials.slice(0, 3)}
    </span>
  );
}

/* ---------------- live pill ---------------- */
export function LivePill({ label = "LIVE" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-slab px-2.5 py-1 font-mono text-[10px] tracking-widest text-lime">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-hot opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-lime" />
      </span>
      {label}
    </span>
  );
}