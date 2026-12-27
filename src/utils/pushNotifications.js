import {
  getVendorPushPublicKey,
  getVendorPushStatus,
  sendVendorTestPush,
  subscribeVendorPush,
} from '../api/vendor';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function sameKey(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  for (let i = 0; i < x.length; i++) if (x[i] !== b[i]) return false;
  return true;
}

export function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** True when running as an installed app (Home Screen), not in a browser tab. */
export function isInstalledApp() {
  if (typeof window === 'undefined') return false;
  return window.navigator.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches);
}

/**
 * What this device can do about notifications:
 *   install-needed  iPhone/iPad in a browser tab: must be opened from the Home Screen icon
 *   unsupported     the browser has no push support
 *   blocked         the vendor said "Block"
 *   off             allowed to ask, not turned on yet
 *   on              permission granted (the server copy is checked separately)
 */
export function getPushSupport() {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIos() && !isInstalledApp()) return 'install-needed';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'granted') return 'on';
  return 'off';
}

/**
 * Register this device for push notifications.
 *   prompt: true  asks for permission (call from a tap)
 *   prompt: false only repairs the subscription when permission was already
 *                 given, e.g. after the server lost it. Never shows a dialog.
 */
export async function ensurePushSubscription({ vendorId, prompt = true } = {}) {
  if (typeof window === 'undefined') return { enabled: false, reason: 'no-window' };
  if (isIos() && !isInstalledApp()) return { enabled: false, reason: 'install-needed' };
  if (!('serviceWorker' in navigator)) return { enabled: false, reason: 'no-service-worker' };
  if (!('PushManager' in window)) return { enabled: false, reason: 'no-push-manager' };
  if (!vendorId) return { enabled: false, reason: 'missing-vendor-id' };

  // Must stay the first await so the permission dialog still counts as a tap on iPhones.
  let perm = Notification.permission;
  if (perm === 'default' && prompt) perm = await Notification.requestPermission();
  if (perm === 'denied') return { enabled: false, reason: 'blocked' };
  if (perm !== 'granted') return { enabled: false, reason: prompt ? 'permission-denied' : 'not-asked' };

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const publicKey = await getVendorPushPublicKey();
  if (!publicKey) return { enabled: false, reason: 'missing-vapid-public-key' };
  const serverKey = urlBase64ToUint8Array(publicKey);

  let sub = await reg.pushManager.getSubscription();
  // A subscription made with another server key can never receive our pushes.
  if (sub && !sameKey(sub.options?.applicationServerKey, serverKey)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
  }
  await subscribeVendorPush({
    vendor_id: vendorId,
    subscription: sub.toJSON ? sub.toJSON() : sub,
  });
  return { enabled: true };
}

/** Quietly re-register when permission is already granted. Safe to call on every app start. */
export async function syncPushSubscription(vendorId) {
  try {
    if (getPushSupport() !== 'on') return { enabled: false, reason: 'not-granted' };
    return await ensurePushSubscription({ vendorId, prompt: false });
  } catch (_e) {
    return { enabled: false, reason: 'error' };
  }
}

/** Does this phone/browser itself hold a push subscription? */
export async function hasLocalSubscription() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.('/');
    return Boolean(await reg?.pushManager?.getSubscription());
  } catch (_e) {
    return false;
  }
}

/** Does the server know a device for this vendor? */
export async function serverPushDevices() {
  try {
    const status = await getVendorPushStatus();
    return { configured: status.configured !== false, devices: Number(status.devices) || 0 };
  } catch (_e) {
    return { configured: true, devices: null };
  }
}

/** Ask the server to push a test notification to this vendor's devices. */
export async function sendTestPush() {
  return sendVendorTestPush();
}

export const PUSH_REASON_TEXT = {
  'install-needed': 'On iPhone, notifications only work from the Home Screen app. Open this app from its Home Screen icon, then try again.',
  'no-service-worker': 'This browser cannot show notifications.',
  'no-push-manager': 'This browser cannot show notifications.',
  unsupported: 'This browser cannot show notifications.',
  blocked: 'Notifications are blocked. Open your phone settings, find this app or site, and allow notifications.',
  'permission-denied': 'You chose not to allow notifications. You can change this in your phone settings.',
  'missing-vapid-public-key': 'Notifications are not set up on the server yet.',
};
