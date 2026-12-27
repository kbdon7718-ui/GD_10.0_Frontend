/*
 * Keeps the installed app from ending on a blank white screen after the phone
 * switches to another app (for example Google Maps) and back.
 *
 *  - A code file that cannot be loaded (the app was updated while it was in the
 *    background, or the network was down) reloads the page once.
 *  - If the page comes back from the background with nothing on screen, it
 *    reloads once.
 *  - Reloads are limited to one every 20 seconds so a real problem can never
 *    turn into a reload loop.
 */

const RELOAD_KEY = "gtc:last-auto-reload";
const RELOAD_GAP_MS = 20 * 1000;
const CHUNK_ERROR =
  /(Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError)/i;

export function isChunkLoadError(error) {
  const message = typeof error === "string" ? error : error?.message || "";
  return error?.name === "ChunkLoadError" || CHUNK_ERROR.test(message);
}

/** Reload the page unless it was already reloaded very recently. Returns true if it reloaded. */
export function reloadOnce(_reason, { now = Date.now, storage, reload } = {}) {
  const store = storage ?? (typeof window !== "undefined" ? window.sessionStorage : null);
  try {
    const last = Number(store?.getItem(RELOAD_KEY));
    if (Number.isFinite(last) && last > 0 && now() - last < RELOAD_GAP_MS) return false;
    store?.setItem(RELOAD_KEY, String(now()));
  } catch (_e) {
    // storage unavailable: still allow the reload
  }
  (reload ?? (() => window.location.reload()))();
  return true;
}

export function installResumeGuards({ win = window, doc = document } = {}) {
  win.addEventListener("vite:preloadError", (event) => {
    event.preventDefault?.();
    reloadOnce("preload");
  });
  win.addEventListener("unhandledrejection", (event) => {
    if (isChunkLoadError(event.reason)) reloadOnce("chunk");
  });
  win.addEventListener("error", (event) => {
    if (isChunkLoadError(event.error || event.message)) reloadOnce("chunk");
  });

  const checkNotBlank = () => {
    if (doc.visibilityState === "hidden") return;
    win.setTimeout(() => {
      const root = doc.getElementById("root");
      if (root && root.childElementCount === 0) reloadOnce("blank");
    }, 1500);
  };
  doc.addEventListener("visibilitychange", checkNotBlank);
  win.addEventListener("pageshow", (event) => {
    // Only when restored from the back/forward cache; a normal load is still starting.
    if (event.persisted) checkNotBlank();
  });
}
