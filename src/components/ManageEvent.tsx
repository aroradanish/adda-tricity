import { useState } from "react";
import { api } from "../api";
import { describeError } from "../feedback";
import { SAFETY_ITEMS, type AppEvent, type SafetyKey } from "../data";
import { useApp } from "../store";
import { VenuePicker } from "./VenuePicker";
import { VenueSearch } from "./VenueSearch";
import type { PlaceResult } from "../locationSearch";
import { uploadCover, uploadPhotos } from "../imageUpload";

interface Props {
  event: AppEvent;
  onSaved: (event: AppEvent) => void;
}

const dateOf = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};
const timeOf = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "19:00";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function ManageEvent({ event, onSaved }: Props) {
  const { pushToast } = useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(dateOf(event.startsAt));
  const [time, setTime] = useState(timeOf(event.startsAt));
  const [capacity, setCapacity] = useState(event.capacity);
  const [price, setPrice] = useState(event.price);
  const [area, setArea] = useState(event.area);
  const [venueNote, setVenueNote] = useState(event.venueNote ?? "");
  const [venueExact, setVenueExact] = useState(!!event.venueExact);
  const [lat, setLat] = useState(event.lat);
  const [lng, setLng] = useState(event.lng);
  const [blurb, setBlurb] = useState(event.blurb);
  const [safety, setSafety] = useState<Record<string, boolean>>({ ...(event.safety ?? {}) });
  const [terms, setTerms] = useState(event.terms ?? "");
  const [cover, setCover] = useState(event.cover ?? "");
  const [photos, setPhotos] = useState<string[]>(event.photos ?? []);
  const [uploading, setUploading] = useState(false);
  const [reason, setReason] = useState("");

  const closed = event.status === "cancelled" || event.status === "completed";

  const save = async () => {
    setBusy(true);
    const starts = new Date(`${date}T${time || "19:00"}`);
    const res = await api<{ event: AppEvent }>(`/api/events/${event.id}/edit`, {
      method: "POST",
      body: {
        startsAt: Number.isNaN(starts.getTime()) ? event.startsAt : starts.toISOString(),
        capacity,
        price,
        area,
        venueNote,
        venueExact,
        lat,
        lng,
        blurb,
        safety,
        terms,
        cover,
        photos,
      },
    });
    setBusy(false);
    if (res.status === 200 && res.data?.event) {
      onSaved(res.data.event);
      pushToast({ emoji: "💾", title: "Event updated", sub: "Attendees were notified", color: "#CBFF3D" });
    } else {
      pushToast({ emoji: "😵", title: "Couldn't save", sub: describeError(res.status, res.error), color: "#FF2E86" });
    }
  };

  const lifecycle = async (action: "cancel" | "complete") => {
    if (action === "cancel" && !window.confirm("Cancel this event? Everyone registered will be notified.")) return;
    setBusy(true);
    const res = await api<{ event: AppEvent }>(`/api/events/${event.id}/${action}`, {
      method: "POST",
      body: { reason },
    });
    setBusy(false);
    if (res.status === 200 && res.data?.event) {
      onSaved(res.data.event);
      pushToast({
        emoji: action === "cancel" ? "🚫" : "🏁",
        title: action === "cancel" ? "Event cancelled" : "Event wrapped",
        sub: "Everyone registered was notified",
        color: action === "cancel" ? "#FF2E86" : "#2FE6E6",
      });
    } else {
      pushToast({ emoji: "😵", title: "That didn't work", sub: describeError(res.status, res.error), color: "#FF2E86" });
    }
  };

  /* searching an address moves the pin; empty address fields get filled in */
  const applyPlace = (p: PlaceResult) => {
    setLat(p.lat);
    setLng(p.lng);
    setVenueExact(true);
    setVenueNote((v) => (v.trim() ? v : `${p.name}${p.detail ? `, ${p.detail}` : ""}`.slice(0, 160)));
    setArea((a) => (a.trim() ? a : (p.area || a).slice(0, 60)));
    pushToast({
      emoji: "📍",
      title: "Pin moved to the venue",
      sub: "Nudge it if the gate is on the other side",
      color: "#2FE6E6",
    });
  };

  const MAX_PHOTOS = 6;
  const onPhotos = async (files: FileList | null) => {
    const picked = Array.from(files ?? []);
    if (!picked.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      pushToast({ emoji: "🖼️", title: "That's the whole album", sub: `Up to ${MAX_PHOTOS} photos per event`, color: "#FFC53D" });
      return;
    }
    setUploading(true);
    const res = await uploadPhotos(picked.slice(0, room));
    setUploading(false);
    if (res.urls.length) setPhotos((p) => [...p, ...res.urls].slice(0, MAX_PHOTOS));
    if (res.error) pushToast({ emoji: "😵", title: "Some photos didn't upload", sub: res.error, color: "#FF2E86" });
  };

  const onFile = async (file: File | undefined | null) => {
    if (!file) return;
    setUploading(true);
    const res = await uploadCover(file);
    setUploading(false);
    if (res.url) {
      setCover(res.url);
      pushToast({ emoji: "🖼️", title: "Cover uploaded", color: "#CBFF3D" });
    } else {
      pushToast({ emoji: "😵", title: "Upload failed", sub: res.error, color: "#FF2E86" });
    }
  };

  return (
    <div className="rounded-[22px] border-[2.5px] border-ink bg-paper2 p-5 shadow-[5px_5px_0_var(--hard)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="label-mono text-violet">organiser tools</p>
          <h3 className="font-display text-xl font-extrabold">Manage this event</h3>
        </div>
        <button className="btn bg-card px-3.5 py-1.5 text-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Close" : "Open editor"}
        </button>
      </div>

      {!open && (
        <p className="mt-2 text-sm text-inksoft">
          Only you can see this panel. Edit the details, change capacity, cancel or mark it
          completed — attendees are notified automatically.
        </p>
      )}

      {open && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="m-date">Date</label>
              <input id="m-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="m-time">Start time</label>
              <input id="m-time" type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="m-cap">Capacity</label>
              <input
                id="m-cap"
                type="number"
                min={event.attendees}
                max={999}
                className="input"
                value={capacity}
                onChange={(e) => setCapacity(Math.max(2, Number(e.target.value)))}
              />
              <p className="mt-1 text-xs text-inksoft">{event.attendees} already registered</p>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold" htmlFor="m-price">Entry fee (₹, 0 = free)</label>
              <input
                id="m-price"
                type="number"
                min={0}
                className="input"
                value={price}
                onChange={(e) => setPrice(Math.max(0, Number(e.target.value)))}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold" htmlFor="m-blurb">Short description</label>
            <textarea
              id="m-blurb"
              className="input min-h-20 resize-y"
              value={blurb}
              onChange={(e) => setBlurb(e.target.value)}
              maxLength={180}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold" htmlFor="m-area">Area / landmark</label>
            <input id="m-area" className="input" value={area} onChange={(e) => setArea(e.target.value)} maxLength={60} />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold" htmlFor="m-venue">Exact venue address</label>
            <input
              id="m-venue"
              className="input"
              placeholder="House / floor / gated society — shown to registered attendees"
              value={venueNote}
              onChange={(e) => setVenueNote(e.target.value)}
              maxLength={160}
            />
          </div>

          <div>
            <VenueSearch city={event.city} onPick={applyPlace} />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-bold">Pin location</p>
            <VenuePicker lat={lat} lng={lng} onChange={(a, b) => { setLat(a); setLng(b); }} height={220} />
            <label className="mt-2 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={venueExact}
                onChange={(e) => setVenueExact(e.target.checked)}
                className="mt-1"
              />
              <span>This pin is the exact venue (otherwise attendees see “approximate location”).</span>
            </label>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-bold">Safety checklist</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {SAFETY_ITEMS.map((item) => (
                <label key={item.key} className="flex items-start gap-2 rounded-lg border-2 border-ink/20 bg-card px-2 py-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={!!safety[item.key]}
                    onChange={(e) => setSafety((s) => ({ ...s, [item.key as SafetyKey]: e.target.checked }))}
                    className="mt-0.5"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold" htmlFor="m-terms">
              Terms &amp; conditions <span className="font-normal text-inksoft">(optional)</span>
            </label>
            <textarea
              id="m-terms"
              className="input min-h-24 resize-y"
              placeholder={"House rules, what the fee covers, refunds — shown to everyone on the event page."}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              maxLength={1200}
            />
            <p className="mt-1 text-xs text-inksoft">
              {terms.trim()
                ? `${terms.trim().length}/1200 · attendees see a “Terms & conditions” button on the event page`
                : "Leave it empty to hide the terms button on the event page"}
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-bold">Cover photo</p>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`btn bg-card px-3 py-1.5 text-xs ${uploading ? "opacity-60" : ""}`} htmlFor="m-cover">
                {uploading ? "⏳ uploading…" : "⬆️ Upload image"}
              </label>
              <input
                id="m-cover"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  void onFile(e.target.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
              <input
                className="input flex-1"
                placeholder="…or paste an https image link"
                value={cover}
                onChange={(e) => setCover(e.target.value)}
                maxLength={300}
              />
              {cover && (
                <button className="btn bg-paper px-3 py-1.5 text-xs" onClick={() => setCover("")}>
                  ✕ remove
                </button>
              )}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-bold">
              Event photos <span className="font-normal text-inksoft">· up to {MAX_PHOTOS}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`btn bg-card px-3 py-1.5 text-xs ${uploading ? "opacity-60" : ""}`}
                htmlFor="m-photos"
              >
                {uploading ? "⏳ uploading…" : "🖼️ Add photos"}
              </label>
              <input
                id="m-photos"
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
              <span className="text-xs text-inksoft">{photos.length}/{MAX_PHOTOS} in the gallery</span>
            </div>
            {photos.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {photos.map((src, i) => (
                  <li key={src} className="relative">
                    <img
                      src={src}
                      alt={`event photo ${i + 1}`}
                      className="h-16 w-24 rounded-lg border-2 border-ink object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotos((p) => p.filter((s) => s !== src))}
                      aria-label={`remove photo ${i + 1}`}
                      className="absolute -top-2 -right-2 grid h-5 w-5 place-items-center rounded-full border-2 border-ink bg-hot text-[10px] text-white"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t-2 border-dashed border-ink/25 pt-4">
            <button className="btn bg-lime" onClick={() => void save()} disabled={busy}>
              {busy ? "saving…" : "Save changes"}
            </button>
            <button className="btn bg-card" onClick={() => setOpen(false)}>Cancel</button>
          </div>

          <div className="rounded-xl border-2 border-dashed border-hot/60 bg-card p-3">
            <p className="text-sm font-bold text-hot">Event lifecycle</p>
            <p className="mt-1 text-xs text-inksoft">
              Cancelling notifies every registered attendee and closes registration. Marking it
              completed keeps the page readable but stops new sign-ups.
            </p>
            <input
              className="input mt-2"
              placeholder="Reason (shown in the cancellation notice)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn bg-card px-3 py-1.5 text-xs" disabled={busy || closed} onClick={() => void lifecycle("cancel")}>
                🚫 Cancel event
              </button>
              <button className="btn bg-card px-3 py-1.5 text-xs" disabled={busy || closed} onClick={() => void lifecycle("complete")}>
                🏁 Mark completed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
