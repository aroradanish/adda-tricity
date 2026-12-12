import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EventCard } from "../components/EventCard";
import { VenuePicker } from "../components/VenuePicker";
import { VenueSearch } from "../components/VenueSearch";
import type { PlaceResult } from "../locationSearch";
import { uploadCover, uploadPhotos } from "../imageUpload";
import { CATEGORIES, CITIES, SAFETY_ITEMS, type AppEvent, type Category, type City, type SafetyKey } from "../data";
import { useApp } from "../store";

const CITY_SEED: Record<City, [number, number]> = {
  Chandigarh: [30.7375, 76.78],
  Mohali: [30.71, 76.7],
  Panchkula: [30.695, 76.856],
};

const EMOJIS = ["🎉", "🚗", "🏠", "🪩", "🎸", "🌴", "🏏", "🍿", "🛶", "☕", "🏕️", "🎤", "🛍️", "📸"];

const GRADIENTS: [string, string][] = [
  ["#6C2BFF", "#FF4FD8"],
  ["#CBFF3D", "#2FE6E6"],
  ["#FF7A1A", "#FFC53D"],
  ["#FF2E86", "#6C2BFF"],
  ["#2FE6E6", "#6C2BFF"],
  ["#16121F", "#FF2E86"],
];

const STEPS = [
  { n: "01", label: "event basics", hint: "name, category, description" },
  { n: "02", label: "date & location", hint: "city, venue, pin, time" },
  { n: "03", label: "entry & capacity", hint: "free or paid, safety" },
  { n: "04", label: "preview & publish", hint: "check it, then go live" },
];

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

const priceLabel = (price: number) => (price > 0 ? `₹${price.toLocaleString("en-IN")} entry` : "free entry");

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "pick a date"
    : d.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

export default function Create() {
  const nav = useNavigate();
  const { publish, pushToast, mode, user, signIn } = useApp();

  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("House Party");
  const [city, setCity] = useState<City>("Chandigarh");
  const [area, setArea] = useState("");
  const [lat, setLat] = useState(CITY_SEED.Chandigarh[0]);
  const [lng, setLng] = useState(CITY_SEED.Chandigarh[1]);
  const [venueNote, setVenueNote] = useState("");
  const [venueExact, setVenueExact] = useState(true);
  const [safety, setSafety] = useState<Record<string, boolean>>({});
  const [terms, setTerms] = useState("");
  const [date, setDate] = useState(tomorrow());
  const [time, setTime] = useState("19:00");
  const [price, setPrice] = useState(0);
  const [capacity, setCapacity] = useState(30);
  const [blurb, setBlurb] = useState("");
  const [vibes, setVibes] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [gradient, setGradient] = useState<[string, string]>(GRADIENTS[0]);
  const [cover, setCover] = useState("");
  const [coverMode, setCoverMode] = useState<"upload" | "link">("upload");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const trimmedCover = cover.trim();
  const coverUrl =
    /^https?:\/\//i.test(trimmedCover) || /^\/uploads\/covers\//.test(trimmedCover)
      ? trimmedCover.slice(0, 300)
      : "";

  const vibeList = vibes
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 4);

  const startsAt = useMemo(() => {
    const d = new Date(`${date}T${time || "19:00"}`);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }, [date, time]);

  const startsInPast = new Date(startsAt).getTime() < Date.now() - 10 * 60_000;
  const safetyScore = SAFETY_ITEMS.filter((i) => safety[i.key]).length;

  const preview: AppEvent = {
    id: "preview",
    title: title.trim() || "Your plan's title here",
    category,
    city,
    area: area.trim() || "your area",
    lat,
    lng,
    venueNote: venueNote.trim() || undefined,
    venueExact,
    safety,
    terms: terms.trim() || undefined,
    startsAt,
    host: { name: "You", initials: "YOU", color: "#6C2BFF", verified: true },
    owned: true,
    price,
    capacity,
    attendees: 1,
    reactions: 0,
    vibes: vibeList.length ? vibeList : ["good vibes", "new faces welcome"],
    blurb: blurb.trim() || "A short, punchy line that makes people stop scrolling…",
    about: [blurb.trim() || "Add the details people always ask for in the group chat."],
    emoji,
    gradient,
    cover: coverUrl || photos[0] || undefined,
    photos,
    going: ["You"],
    promotion: null,
  };

  const basicsOk = title.trim().length > 2 && blurb.trim().length > 9;
  const entryOk = capacity >= 2 && capacity <= 999 && price >= 0;
  const coverOk = !cover.trim() || !!coverUrl;
  const valid = basicsOk && !startsInPast && entryOk && coverOk;

  /* a searched place moves the pin, and fills the address fields if empty */
  const applyPlace = (p: PlaceResult) => {
    setLat(p.lat);
    setLng(p.lng);
    setVenueExact(true);
    if (!venueNote.trim()) setVenueNote(`${p.name}${p.detail ? `, ${p.detail}` : ""}`.slice(0, 160));
    if (!area.trim() && p.area) setArea(p.area.slice(0, 44));
    pushToast({
      emoji: "📍",
      title: "Pin moved to the venue",
      sub: "Nudge it if the gate is on the other side",
      color: "#2FE6E6",
    });
  };

  const go = (next: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, next)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const advance = () => {
    if (step === 0 && !basicsOk) {
      pushToast({
        emoji: "🧐",
        title: "Add a name and a line",
        sub: "A title of 3+ characters and a description of 10+",
        color: "#FFC53D",
      });
      return;
    }
    if (step === 1 && startsInPast) {
      pushToast({ emoji: "⏰", title: "Pick a future date", sub: "That start time has already gone", color: "#FFC53D" });
      return;
    }
    if (step === 2 && !entryOk) {
      pushToast({ emoji: "🎟", title: "Check your numbers", sub: "Capacity 2–999 and a real entry fee", color: "#FFC53D" });
      return;
    }
    go(step + 1);
  };

  const onFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      pushToast({ emoji: "🙅", title: "That's not an image", sub: "PNG, JPG, WebP or GIF please", color: "#FF2E86" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      pushToast({ emoji: "🐘", title: "Too heavy", sub: "Keep the original under 10 MB", color: "#FF2E86" });
      return;
    }
    if (!user && mode === "server") {
      pushToast({ emoji: "🔐", title: "Sign in to upload", sub: "Taking you to sign-in…", color: "#2FE6E6" });
      window.setTimeout(() => signIn("/create"), 800);
      return;
    }
    setUploading(true);
    const res = await uploadCover(file);
    setUploading(false);
    if (res.url) {
      setCover(res.url);
      pushToast({ emoji: "🖼️", title: "Cover uploaded", sub: "It's now the card poster", color: "#CBFF3D" });
    } else {
      pushToast({ emoji: "😵", title: "Upload failed", sub: res.error || "Try a link instead", color: "#FF2E86" });
      if (res.error?.includes("limit")) setCoverMode("link");
    }
  };

  /* up to six extra photos ride along with the cover */
  const MAX_PHOTOS = 6;
  const onPhotos = async (files: FileList | null) => {
    const picked = Array.from(files ?? []);
    if (!picked.length) return;
    if (!user && mode === "server") {
      pushToast({ emoji: "🔐", title: "Sign in to upload", sub: "Taking you to sign-in…", color: "#2FE6E6" });
      window.setTimeout(() => signIn("/create"), 800);
      return;
    }
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      pushToast({ emoji: "🖼️", title: "That's the whole album", sub: `Up to ${MAX_PHOTOS} photos per event`, color: "#FFC53D" });
      return;
    }
    setUploading(true);
    const res = await uploadPhotos(picked.slice(0, room));
    setUploading(false);
    if (res.urls.length) setPhotos((p) => [...p, ...res.urls].slice(0, MAX_PHOTOS));
    if (res.error) {
      pushToast({ emoji: "😵", title: "Some photos didn't upload", sub: res.error, color: "#FF2E86" });
    } else {
      pushToast({ emoji: "🖼️", title: "Photos added", sub: "They'll show in the event gallery", color: "#CBFF3D" });
    }
  };

  /* -------- only signed-in people can drop a plan -------- */
  if (mode === "loading") {
    return (
      <div className="mx-auto grid min-h-[60vh] max-w-[1280px] place-items-center px-4">
        <p className="label-mono animate-pulse text-inksoft">checking your pass…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 pt-8 sm:px-6">
        <span className="sticker -rotate-2 bg-lime">🪧 create an event · about a minute</span>
        <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
          What are you <span className="text-violet">organising?</span>
        </h1>
        <div className="relative mt-8 overflow-hidden rounded-[26px] border-[3px] border-ink bg-card p-10 text-center shadow-[9px_9px_0_0_var(--hard)]">
          <div className="pointer-events-none absolute inset-0 dotgrid opacity-40" />
          <span className="anim-float relative mx-auto grid h-20 w-20 place-items-center rounded-[22px] border-[3px] border-ink bg-sun text-4xl">
            🔐
          </span>
          <p className="relative mt-5 font-display text-3xl font-extrabold">Sign in to create an event</p>
          <p className="relative mx-auto mt-2 max-w-md text-inksoft">
            Events are posted by real accounts — that keeps the board accountable and gives you the
            attendee list, the group chat and your organiser dashboard afterwards.
          </p>
          <button className="btn btn-lg relative mt-6 bg-lime" onClick={() => signIn("/create")}>
            🔑 Sign in, then create your event
          </button>
          <p className="relative mt-3 font-mono text-[11px] text-inksoft">
            guests can still browse, join the map and read every plan
          </p>
        </div>
      </div>
    );
  }

  const submit = async () => {
    if (!valid) {
      pushToast({
        emoji: "🧐",
        title: "Almost there",
        sub: !basicsOk ? "Title + one real sentence, please" : !coverOk ? "Fix the cover link" : "Pick a future date and time",
        color: "#FFC53D",
      });
      return;
    }
    const id = await publish({
      title: title.trim(),
      category,
      city,
      area: area.trim() || `${city}`,
      lat,
      lng,
      startsAt,
      price,
      capacity,
      blurb: blurb.trim(),
      vibes: vibeList,
      emoji,
      gradient,
      cover: coverUrl || photos[0] || "",
      photos,
      venueNote: venueNote.trim(),
      venueExact,
      safety,
      terms: terms.trim(),
    });
    if (id) nav(`/events/${id}`, { state: { created: true } });
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-6">
      <span className="sticker -rotate-2 bg-lime">🪧 create an event · four quick steps</span>
      <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
        What are you <span className="text-violet">organising?</span>
      </h1>
      <p className="mt-2 max-w-xl text-inksoft">
        One step at a time — basics, where and when, numbers, then a preview before it goes live.
        You can edit or cancel it later from the event page.
      </p>

      {/* -------- stepper -------- */}
      <ol className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="create event steps">
        {STEPS.map((s, i) => {
          const current = i === step;
          const done = i < step;
          return (
            <li key={s.n}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={current ? "step" : undefined}
                className={`w-full rounded-2xl border-2 border-ink px-3 py-2.5 text-left transition ${
                  current ? "bg-slab text-lime shadow-[4px_4px_0_0_var(--hard)]" : done ? "bg-lime" : "bg-card"
                }`}
                style={current ? undefined : { boxShadow: "3px 3px 0 var(--hard)" }}
              >
                <span className="label-mono block opacity-80">
                  {s.n} {done ? "· done" : current ? "· now" : ""}
                </span>
                <span className="block font-display text-sm font-extrabold sm:text-base">{s.label}</span>
                <span className={`hidden font-mono text-[10px] sm:block ${current ? "text-lime/70" : "text-inksoft"}`}>
                  {s.hint}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 rounded-[24px] border-[2.5px] border-ink bg-card p-4 shadow-[6px_6px_0_0_var(--hard)] sm:p-6">
        <p className="label-mono text-inksoft">
          step {step + 1} of {STEPS.length} · {STEPS[step].label}
        </p>

        {/* ================= 1 · basics ================= */}
        {step === 0 && (
          <div className="mt-3 space-y-5">
            <div>
              <label className="label-mono block pb-1.5" htmlFor="f-title">
                plan name
              </label>
              <input
                id="f-title"
                className="input font-display text-lg font-bold"
                placeholder="e.g. Rooftop Sufi & Chai Night"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={54}
                autoFocus
              />
            </div>

            <div>
              <p className="label-mono pb-1.5">what kind of scene</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setCategory(c.name);
                      setEmoji(c.emoji);
                    }}
                    className={`btn px-3.5 py-2 text-sm ${category === c.name ? "text-ink" : "bg-paper"}`}
                    style={category === c.name ? { background: c.color } : undefined}
                  >
                    {c.emoji} {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label-mono block pb-1.5" htmlFor="f-blurb">
                description
              </label>
              <textarea
                id="f-blurb"
                className="input min-h-24 resize-y"
                placeholder="Kahwa, fuzz and old Sufi vinyl on a Sector 22 rooftop…"
                value={blurb}
                onChange={(e) => setBlurb(e.target.value)}
                maxLength={160}
              />
              <p className="mt-1 font-mono text-[11px] text-inksoft">
                {blurb.length}/160 · this is the line people read on the card
              </p>
            </div>

            <div>
              <label className="label-mono block pb-1.5" htmlFor="f-vibes">
                vibes <span className="text-inksoft">(optional, comma separated, max 4)</span>
              </label>
              <input
                id="f-vibes"
                className="input"
                placeholder="cozy, carpool from CHD, afters at chai stall"
                value={vibes}
                onChange={(e) => setVibes(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* ================= 2 · date & location ================= */}
        {step === 1 && (
          <div className="mt-3 space-y-5">
            <div>
              <p className="label-mono pb-1.5">which city</p>
              <div className="flex flex-wrap gap-2">
                {CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCity(c);
                      setLat(CITY_SEED[c][0]);
                      setLng(CITY_SEED[c][1]);
                    }}
                    className={`btn px-4 py-2 text-sm ${city === c ? "bg-slab text-lime" : "bg-paper"}`}
                  >
                    📍 {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label-mono block pb-1.5" htmlFor="f-area">
                area / landmark
              </label>
              <input
                id="f-area"
                className="input"
                placeholder="e.g. Sector 22, Phase 5, Mansa Devi"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                maxLength={44}
              />
              <label className="label-mono mt-3 block pb-1.5" htmlFor="f-venue">
                exact venue <span className="text-inksoft">(optional, shown to registered attendees)</span>
              </label>
              <input
                id="f-venue"
                className="input"
                placeholder="Flat / house number or the venue's name"
                value={venueNote}
                onChange={(e) => setVenueNote(e.target.value)}
                maxLength={160}
              />
            </div>

            <div>
              <VenueSearch city={city} onPick={applyPlace} />
            </div>

            <div>
              <p className="text-sm font-bold">put the pin on the venue</p>
              <p className="mt-1 mb-2 text-xs text-inksoft">
                Tap the map or drag the pin. This is what attendees see on the event map, so place it
                on the actual venue, not the middle of the city.
              </p>
              <VenuePicker lat={lat} lng={lng} onChange={(a, b) => { setLat(a); setLng(b); }} height={340} />
              <label className="mt-2 flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={venueExact}
                  onChange={(e) => setVenueExact(e.target.checked)}
                  className="mt-1"
                />
                <span>
                  This pin is the exact venue.{" "}
                  <span className="text-inksoft">
                    Leave unticked if it's only the neighbourhood — the event page will say so.
                  </span>
                </span>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-mono block pb-1.5" htmlFor="f-date">
                  date
                </label>
                <input
                  id="f-date"
                  type="date"
                  className="input"
                  min={new Date().toISOString().slice(0, 10)}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div>
                <label className="label-mono block pb-1.5" htmlFor="f-time">
                  start time
                </label>
                <input
                  id="f-time"
                  type="time"
                  className="input"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>
            {startsInPast && (
              <p className="font-mono text-[11px] text-hot">that start time has already gone — pick a future one</p>
            )}
          </div>
        )}

        {/* ================= 3 · entry & capacity ================= */}
        {step === 2 && (
          <div className="mt-3 space-y-5">
            <div>
              <p className="label-mono pb-1.5">entry</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPrice(0)}
                  className={`btn px-4 py-2 text-sm ${price === 0 ? "bg-lime" : "bg-paper"}`}
                >
                  🎉 free entry
                </button>
                <button
                  type="button"
                  onClick={() => setPrice((p) => (p > 0 ? p : 200))}
                  className={`btn px-4 py-2 text-sm ${price > 0 ? "bg-lime" : "bg-paper"}`}
                >
                  💸 paid entry
                </button>
              </div>
              {price > 0 && (
                <label className="mt-3 block">
                  <span className="label-mono block pb-1.5">fee per person (₹)</span>
                  <input
                    id="f-price"
                    type="number"
                    min={1}
                    className="input"
                    value={price}
                    onChange={(e) => setPrice(Math.max(0, Number(e.target.value)))}
                  />
                  <span className="mt-1 block font-mono text-[11px] text-inksoft">
                    collected directly by you — adda doesn't process payments yet
                  </span>
                </label>
              )}
            </div>

            <div>
              <label className="label-mono block pb-1.5" htmlFor="f-cap">
                registration capacity
              </label>
              <input
                id="f-cap"
                type="number"
                min={2}
                max={999}
                className="input"
                value={capacity}
                onChange={(e) => setCapacity(Math.max(2, Number(e.target.value)))}
              />
              <p className="mt-1 font-mono text-[11px] text-inksoft">2–999 people · closes itself when it fills</p>
            </div>

            <div>
              <p className="label-mono pb-1.5">safety checklist</p>
              <p className="mb-2 text-xs text-inksoft">
                Confirm what you've actually arranged. The answers appear on the event page — this is
                self-declared, not an inspection. Required for any event over 50 people.
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SAFETY_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start gap-2 rounded-xl border-2 border-ink/20 bg-paper px-2.5 py-2 text-xs"
                    title={item.hint}
                  >
                    <input
                      type="checkbox"
                      checked={!!safety[item.key]}
                      onChange={(e) => setSafety((s) => ({ ...s, [item.key as SafetyKey]: e.target.checked }))}
                      className="mt-0.5"
                    />
                    <span>
                      <b>{item.label}</b>
                      <span className="block text-inksoft">{item.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-2 font-mono text-[11px] text-inksoft">
                {safetyScore}/{SAFETY_ITEMS.length} confirmed
              </p>
              {capacity > 50 && safetyScore === 0 && (
                <p className="mt-1 font-mono text-[11px] text-hot">
                  over 50 people — please confirm at least one safety item
                </p>
              )}
            </div>

            <div>
              <label className="label-mono block pb-1.5" htmlFor="f-terms">
                terms &amp; conditions <span className="text-inksoft">(optional)</span>
              </label>
              <p className="mb-2 text-xs text-inksoft">
                House rules, what the fee covers, refunds, what to bring. Attendees can open these
                from the event page before they register.
              </p>
              <textarea
                id="f-terms"
                className="input min-h-28 resize-y"
                placeholder={"e.g. No entry after 9 pm. Entry fee covers snacks, not drinks.\nCancellations up to 24 hours before the start are refunded in full."}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                maxLength={1200}
              />
              <p className="mt-1 font-mono text-[11px] text-inksoft">
                {terms.length}/1200 · leave it empty and no terms button shows on your event page
              </p>
            </div>
          </div>
        )}

        {/* ================= 4 · preview & publish ================= */}
        {step === 3 && (
          <div className="mt-3 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-2xl font-extrabold">Look it over</p>
              <button type="button" onClick={() => go(0)} className="btn bg-card px-3 py-1.5 text-xs">
                ✏️ edit basics
              </button>
            </div>

            {/* cover styling lives here, next to the card it changes */}
            <div className="rounded-[22px] border-2 border-ink bg-paper2 p-4">
              <p className="label-mono text-inksoft">cover & card look</p>
              <p className="mt-1 mb-3 text-xs text-inksoft">
                Pick the emoji and colour that show when there's no photo. Changes appear on the
                preview below straight away.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="label-mono pb-1.5">cover emoji</p>
                  <div className="flex flex-wrap gap-2">
                    {EMOJIS.map((e) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => setEmoji(e)}
                        aria-pressed={emoji === e}
                        className={`grid h-10 w-10 place-items-center rounded-xl border-2 border-ink text-xl transition ${
                          emoji === e ? "bg-lime shadow-[3px_3px_0_0_var(--hard)]" : "bg-card hover:bg-paper"
                        }`}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="label-mono pb-1.5">cover colour</p>
                  <div className="flex flex-wrap gap-2">
                    {GRADIENTS.map((g) => (
                      <button
                        key={g[0]}
                        type="button"
                        onClick={() => setGradient(g)}
                        aria-label={`gradient ${g[0]}`}
                        aria-pressed={gradient[0] === g[0]}
                        className={`h-10 w-14 rounded-xl border-2 border-ink transition ${
                          gradient[0] === g[0] ? "shadow-[3px_3px_0_0_var(--hard)] scale-105" : ""
                        }`}
                        style={{ backgroundImage: `linear-gradient(135deg, ${g[0]}, ${g[1]})` }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <p className="label-mono block pb-1.5">
                  cover image <span className="text-inksoft">(optional, replaces the emoji tile)</span>
                </p>
                <div className="mb-2.5 flex gap-2">
                  {(["upload", "link"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCoverMode(m)}
                      className={`btn px-3.5 py-1.5 text-xs ${coverMode === m ? "bg-slab text-lime" : "bg-card"}`}
                    >
                      {m === "upload" ? "⬆️ upload a file" : "🔗 paste a link"}
                    </button>
                  ))}
                </div>

                {coverMode === "upload" ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="f-cover-file"
                      className={`btn bg-card px-4 py-2.5 text-sm ${uploading ? "opacity-60" : ""}`}
                    >
                      {uploading ? "⏳ compressing…" : "🖼️ Choose an image"}
                    </label>
                    <input
                      id="f-cover-file"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => {
                        void onFile(e.target.files?.[0]);
                        e.currentTarget.value = "";
                      }}
                    />
                    {coverUrl && (
                      <img
                        src={coverUrl}
                        alt="cover preview"
                        className="h-14 w-24 rounded-xl border-2 border-ink object-cover shadow-[3px_3px_0_0_var(--hard)]"
                      />
                    )}
                    {coverUrl && (
                      <button type="button" className="btn bg-card px-3 py-1.5 text-xs" onClick={() => setCover("")}>
                        ✕ remove
                      </button>
                    )}
                  </div>
                ) : (
                  <input
                    id="f-cover"
                    className="input"
                    placeholder="https://… paste an image link"
                    value={cover}
                    onChange={(e) => setCover(e.target.value)}
                    maxLength={300}
                  />
                )}
                <p className="mt-1 font-mono text-[11px] text-inksoft">
                  {coverMode === "link" && cover.trim() && !coverUrl
                    ? "⚠️ needs to start with http:// or https://"
                    : "your photo becomes the card poster — leave it empty to keep the gradient"}
                </p>
              </div>

              <div className="mt-4 border-t-2 border-dashed border-ink/25 pt-4">
                <p className="label-mono block pb-1.5">
                  event photos <span className="text-inksoft">(optional · up to {MAX_PHOTOS})</span>
                </p>
                <p className="mb-2.5 text-xs text-inksoft">
                  Venue shots, last edition, the vibe — these become a gallery on the event page. The
                  first photo is used as the poster when you haven't set a cover.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="f-photos"
                    className={`btn bg-card px-4 py-2 text-sm ${uploading ? "opacity-60" : ""}`}
                  >
                    {uploading ? "⏳ uploading…" : "🖼️ Add photos"}
                  </label>
                  <input
                    id="f-photos"
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    disabled={uploading || photos.length >= MAX_PHOTOS}
                    onChange={(e) => {
                      void onPhotos(e.target.files);
                      e.currentTarget.value = "";
                    }}
                  />
                  <span className="font-mono text-[11px] text-inksoft">
                    {photos.length}/{MAX_PHOTOS} added
                  </span>
                </div>
                {photos.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {photos.map((src, i) => (
                      <li key={src} className="relative">
                        <img
                          src={src}
                          alt={`event photo ${i + 1}`}
                          className="h-20 w-28 rounded-xl border-2 border-ink object-cover shadow-[3px_3px_0_0_var(--hard)]"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotos((p) => p.filter((s) => s !== src))}
                          aria-label={`remove photo ${i + 1}`}
                          className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-hot text-xs text-white"
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="rounded-[22px] border-[2.5px] border-ink bg-paper p-3 sm:p-4">
              <p className="label-mono mb-2 text-inksoft">how the card looks on the board</p>
              <div className="max-w-[360px]">
                <EventCard event={preview} />
              </div>
            </div>

            <div className="rounded-[22px] border-2 border-ink bg-paper p-4">
              <p className="label-mono text-inksoft">how the event page reads</p>
              <p className="mt-2 font-display text-3xl font-extrabold">{preview.title}</p>
              <p className="mt-1 text-sm text-inksoft">{preview.blurb}</p>
              <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                {[
                  { l: "Date and time", v: fmtDate(startsAt), i: "🗓" },
                  {
                    l: "Venue",
                    v: venueNote.trim()
                      ? `${venueNote.trim()} · ${preview.area}, ${city}`
                      : `${preview.area}, ${city}`,
                    i: "📍",
                  },
                  {
                    l: "Pin accuracy",
                    v: venueExact ? "Exact venue placed by the organiser" : "Approximate area — confirm the address in chat",
                    i: "🧭",
                  },
                  { l: "Entry", v: priceLabel(price), i: "🎟" },
                  { l: "Capacity", v: `0 registered of ${capacity}`, i: "👥" },
                  { l: "Safety", v: `${safetyScore}/${SAFETY_ITEMS.length} confirmed`, i: "🛡" },
                ].map((row) => (
                  <div key={row.l} className="rounded-xl border-2 border-ink/15 bg-card px-3 py-2">
                    <dt className="label-mono text-inksoft">{row.i} {row.l}</dt>
                    <dd className="text-sm font-bold">{row.v}</dd>
                  </div>
                ))}
              </dl>

              {vibeList.length > 0 && (
                <p className="mt-3 flex flex-wrap gap-1.5">
                  {vibeList.map((v) => (
                    <span key={v} className="sticker bg-paper2 text-[10px]">{v}</span>
                  ))}
                </p>
              )}

              {price > 0 && (
                <p className="mt-3 rounded-xl border-2 border-dashed border-ink/40 bg-card px-3 py-2 text-xs text-inksoft">
                  Paid entry is arranged directly with you at the event — adda does not process payments.
                  Confirm the amount, what it covers and refund terms in the group chat.
                </p>
              )}
            </div>

            <div className="rounded-2xl border-2 border-dashed border-ink bg-paper2 p-4 text-sm">
              <p className="font-bold">💡 Pro tip</p>
              <p className="mt-1 text-inksoft">
                Once it's live, head to <span className="font-bold text-violet">Promote</span> to see the
                boost prices. Boosts are not on sale yet.
              </p>
            </div>
          </div>
        )}

        {/* -------- footer nav -------- */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t-2 border-dashed border-ink/25 pt-5">
          {step > 0 && (
            <button className="btn bg-card" onClick={() => go(step - 1)}>
              ← Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button className="btn bg-lime" onClick={advance}>
              Continue →
            </button>
          ) : (
            <button className="btn btn-lg bg-lime" onClick={submit} disabled={!valid}>
              Publish event 🚀
            </button>
          )}
          <button className="btn bg-card" onClick={() => nav(-1)}>
            Cancel
          </button>
          {step === STEPS.length - 1 && !valid && (
            <span className="font-mono text-[11px] text-inksoft">
              {startsInPast
                ? "fix the date on step 2"
                : !basicsOk
                  ? "add a name and description on step 1"
                  : !coverOk
                    ? "fix the cover link above"
                    : "capacity must be 2–999"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
