import { useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../ui/dialog";

/** Photo links from an offer / pickup / board post, whatever key the source used. */
export function getPhotos(source) {
  const raw = source?.photos ?? source?.photo_urls ?? source?.media ?? [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((p) => (typeof p === "string" ? p : p?.url))
    .filter((u) => typeof u === "string" && /^https:\/\//.test(u))
    .slice(0, 4);
}

/** Full-screen viewer for a list of photos, opened at `index` (null = closed). */
export function PhotoViewer({ photos, index, onIndexChange, onClose, onBroken, label = "Customer photos" }) {
  const list = photos || [];
  const current = index == null || !list.length ? null : list[Math.min(index, list.length - 1)];
  const at = index == null ? 0 : Math.min(index, Math.max(0, list.length - 1));
  return (
    <Dialog open={current != null} onOpenChange={(v) => (v ? null : onClose?.())}>
      <DialogContent className="gt-photos__viewer p-0 sm:max-w-2xl">
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <DialogDescription className="sr-only">
          Photo {at + 1} of {list.length}
        </DialogDescription>
        {current ? (
          <div className="gt-photos__stage">
            <img src={current} alt={`${label} ${at + 1}`} onError={() => onBroken?.(current)} />
            {list.length > 1 ? (
              <>
                <button
                  type="button"
                  className="gt-photos__nav"
                  data-side="left"
                  onClick={() => onIndexChange?.((at - 1 + list.length) % list.length)}
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  className="gt-photos__nav"
                  data-side="right"
                  onClick={() => onIndexChange?.((at + 1) % list.length)}
                  aria-label="Next photo"
                >
                  <ChevronRight className="size-5" />
                </button>
                <span className="gt-photos__count">{at + 1} / {list.length}</span>
              </>
            ) : null}
          </div>
        ) : (
          <div className="gt-photos__stage gt-muted">
            <ImageOff className="size-6" aria-hidden="true" /> Photo unavailable
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Customer reference photos. Thumbnails open a full-size viewer so the vendor
 * can judge the amount and condition of the scrap before accepting.
 */
export default function PhotoStrip({ photos, label = "Customer photos", size = "md" }) {
  const [open, setOpen] = useState(null);
  const [broken, setBroken] = useState(() => new Set());
  const list = (photos || []).filter((u) => !broken.has(u));
  if (!list.length) return null;

  const markBroken = (url) => setBroken((prev) => new Set(prev).add(url));

  return (
    <div className="gt-photos" data-size={size}>
      <div className="gt-muted-label">{label}</div>
      <ul className="gt-photos__row">
        {list.map((url, i) => (
          <li key={url}>
            <button type="button" className="gt-photos__thumb" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${list.length}`}>
              <img src={url} alt="" loading="lazy" decoding="async" onError={() => markBroken(url)} />
            </button>
          </li>
        ))}
      </ul>
      <PhotoViewer photos={list} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} onBroken={markBroken} label={label} />
    </div>
  );
}
