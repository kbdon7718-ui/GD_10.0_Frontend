import { toast } from "sonner";

/*
 * Vendor alerts: a short tune, vibration, an in-app toast and (when the tab
 * is in the background) a system notification.
 *
 *   notify({ kind, title, body, tag })   one-off alert
 *   startRinging(key) / stopRinging(key) repeat the request tune until answered
 *
 * Sound can be turned off from Profile; the choice is kept on this device.
 * Browsers only play audio after the user has touched the page once, so the
 * audio engine is unlocked on the first tap/click.
 */

const SOUND_KEY = "gtc:alert-sound";
const RING_EVERY_MS = 3500;
const RING_MAX_MS = 2 * 60 * 1000;

const TUNES = {
  // Rising four-note chime: clearly "something new arrived".
  request: [
    [784, 0.0, 0.16],
    [988, 0.14, 0.16],
    [1175, 0.28, 0.16],
    [1568, 0.42, 0.34],
  ],
  // Two notes up: good news (order assigned, offer accepted).
  success: [
    [880, 0.0, 0.16],
    [1319, 0.15, 0.32],
  ],
  // Two notes down: something was taken away (cancelled, taken by another vendor).
  warn: [
    [988, 0.0, 0.18],
    [740, 0.17, 0.32],
  ],
  // Single soft note: for your information.
  info: [[1047, 0.0, 0.24]],
};

const VIBRATION = {
  request: [220, 90, 220, 90, 320],
  success: [120, 60, 120],
  warn: [300],
  info: [80],
};

let ctx = null;
let unlockedListenerAdded = false;

function audioContext() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch (_e) {
      ctx = null;
    }
  }
  return ctx;
}

/** Call once at start-up: resumes audio on the first user gesture. */
export function primeAlerts() {
  if (unlockedListenerAdded || typeof window === "undefined") return;
  unlockedListenerAdded = true;
  const unlock = () => {
    const c = audioContext();
    if (c && c.state === "suspended") c.resume().catch(() => {});
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

export function isSoundOn() {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "0";
  } catch (_e) {
    return true;
  }
}

export function setSoundOn(on) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch (_e) {}
  if (!on) stopAllRinging();
}

/** Play one of the tunes ("request" | "success" | "warn" | "info"). */
export function playTune(kind = "info", { force = false } = {}) {
  if (!force && !isSoundOn()) return;
  const c = audioContext();
  if (!c) return;
  try {
    if (c.state === "suspended") c.resume().catch(() => {});
    const start = c.currentTime + 0.02;
    const master = c.createGain();
    master.gain.value = 0.18;
    master.connect(c.destination);
    for (const [freq, at, len] of TUNES[kind] || TUNES.info) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      // Soft attack and decay so it sounds like a chime, not a buzzer.
      gain.gain.setValueAtTime(0.0001, start + at);
      gain.gain.exponentialRampToValueAtTime(1, start + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + len);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start + at);
      osc.stop(start + at + len + 0.05);
    }
  } catch (_e) {
    // Audio is a nice-to-have; never break the app over it.
  }
}

function vibrate(kind) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(VIBRATION[kind] || VIBRATION.info);
  } catch (_e) {}
}

async function systemNotification(title, body, tag) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (window.Notification.permission !== "granted") return;
  // Only when the vendor is not looking at the app; otherwise the toast is enough.
  if (typeof document !== "undefined" && document.visibilityState === "visible") return;
  const options = { body, tag, renotify: true, icon: "/logo192.png", badge: "/favicon.ico", data: { url: "/" } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.showNotification) {
      await reg.showNotification(title, options);
      return;
    }
  } catch (_e) {}
  try {
    // eslint-disable-next-line no-new
    new window.Notification(title, options);
  } catch (_e) {}
}

/**
 * One alert. `kind` picks the tune and toast style. Pass `silent` to skip the
 * sound (e.g. when a ring loop already plays).
 */
export function notify({ kind = "info", title, body = "", tag, silent = false, toastOptions } = {}) {
  if (!silent) playTune(kind);
  vibrate(kind);
  const show = kind === "success" ? toast.success : kind === "warn" ? toast.warning || toast.error : toast;
  try {
    show(title, { description: body || undefined, id: tag, ...(toastOptions || {}) });
  } catch (_e) {}
  systemNotification(title, body, tag || `gtc-${kind}`);
}

// --- ringing ------------------------------------------------------------------
const rings = new Map();

/** Repeat the request tune (and vibration) for `key` until stopRinging(key). */
export function startRinging(key) {
  if (!key || rings.has(key)) return;
  const startedAt = Date.now();
  const tick = () => {
    if (Date.now() - startedAt > RING_MAX_MS) {
      stopRinging(key);
      return;
    }
    playTune("request");
    vibrate("request");
  };
  tick();
  rings.set(key, setInterval(tick, RING_EVERY_MS));
}

export function stopRinging(key) {
  const id = rings.get(key);
  if (id) clearInterval(id);
  rings.delete(key);
}

export function stopAllRinging() {
  for (const key of [...rings.keys()]) stopRinging(key);
}

export function notificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return window.Notification.permission;
}
