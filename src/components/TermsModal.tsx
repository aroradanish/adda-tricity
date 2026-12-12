import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface Props {
  terms: string;
  eventTitle: string;
  onClose: () => void;
}

/** Read-only sheet for the terms an organiser wrote. Nothing here is set by adda. */
export function TermsModal({ terms, eventTitle, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeFn.current();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[10003] grid place-items-center bg-ink/60 px-4 py-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-[24px] border-[3px] border-ink bg-card"
        style={{ boxShadow: "7px 7px 0 var(--hard)" }}
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-ink bg-sun px-5 py-4">
          <div className="min-w-0">
            <p className="label-mono">📜 terms &amp; conditions</p>
            <h2 id="terms-heading" className="font-display text-2xl leading-tight font-extrabold">
              {eventTitle}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close terms and conditions"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-card text-base"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink/90">{terms}</p>
        </div>

        <div className="border-t-2 border-ink bg-paper px-5 py-3">
          <p className="font-mono text-[10px] text-inksoft">
            written and enforced by the organiser — adda doesn't set, vet or guarantee these terms
          </p>
          <button type="button" onClick={onClose} className="btn mt-2 w-full bg-lime px-4 py-2 text-sm">
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
