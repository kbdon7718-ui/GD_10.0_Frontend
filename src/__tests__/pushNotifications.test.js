const api = vi.hoisted(() => ({ key: "BOfP4lssezbt1ll3tabpqyxOZN9J0qkAiX0Jlum-4ZQ83AvTBArSdud-IxqMVlkbM8Zm9-a4RT9fWdnAyaK2DVE" }));
vi.mock("../api/vendor", () => ({
  getVendorPushPublicKey: vi.fn(async () => api.key),
  getVendorPushStatus: vi.fn(async () => ({ configured: true, devices: 2 })),
  sendVendorTestPush: vi.fn(async () => ({ enabled: true, devices: 1, sent: 1 })),
  subscribeVendorPush: vi.fn(async () => ({ success: true })),
}));

import * as vendorApi from "../api/vendor";
import { ensurePushSubscription, getPushSupport, serverPushDevices, syncPushSubscription } from "../utils/pushNotifications";

const VENDOR = "11111111-1111-4111-8111-111111111111";
const ua = (value) => Object.defineProperty(window.navigator, "userAgent", { value, configurable: true });
let subscription;
let registration;

function setup({ permission = "default", standalone = false, existing = null } = {}) {
  subscription = existing;
  registration = {
    pushManager: {
      getSubscription: vi.fn(async () => subscription),
      subscribe: vi.fn(async () => {
        subscription = { toJSON: () => ({ endpoint: "https://push.example/abc" }), unsubscribe: vi.fn(async () => true), options: {} };
        return subscription;
      }),
    },
  };
  Object.defineProperty(window.navigator, "serviceWorker", {
    value: { register: vi.fn(async () => registration), ready: Promise.resolve(registration), getRegistration: vi.fn(async () => registration) },
    configurable: true,
  });
  window.PushManager = function PushManager() {};
  window.Notification = Object.assign(vi.fn(), { permission, requestPermission: vi.fn(async () => "granted") });
  window.matchMedia = vi.fn(() => ({ matches: standalone }));
  Object.defineProperty(window.navigator, "standalone", { value: standalone, configurable: true });
}

beforeEach(() => {
  vi.clearAllMocks();
  ua("Mozilla/5.0 (Linux; Android 14) Chrome/120");
});

test("turning notifications on asks permission, subscribes and registers with the server", async () => {
  setup({ permission: "default" });
  const res = await ensurePushSubscription({ vendorId: VENDOR });
  expect(res).toEqual({ enabled: true });
  expect(window.Notification.requestPermission).toHaveBeenCalled();
  expect(registration.pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
  expect(vendorApi.subscribeVendorPush).toHaveBeenCalledWith({ vendor_id: VENDOR, subscription: { endpoint: "https://push.example/abc" } });
});

test("the silent sync never shows a permission dialog", async () => {
  setup({ permission: "default" });
  expect(await syncPushSubscription(VENDOR)).toEqual({ enabled: false, reason: "not-granted" });
  expect(window.Notification.requestPermission).not.toHaveBeenCalled();

  setup({ permission: "granted" });
  expect(await syncPushSubscription(VENDOR)).toEqual({ enabled: true });
  expect(window.Notification.requestPermission).not.toHaveBeenCalled();
  expect(vendorApi.subscribeVendorPush).toHaveBeenCalledTimes(1);
});

test("a subscription made with another server key is replaced", async () => {
  const old = { options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer }, unsubscribe: vi.fn(async () => true), toJSON: () => ({ endpoint: "old" }) };
  setup({ permission: "granted", existing: old });
  expect(await ensurePushSubscription({ vendorId: VENDOR, prompt: false })).toEqual({ enabled: true });
  expect(old.unsubscribe).toHaveBeenCalled();
  expect(registration.pushManager.subscribe).toHaveBeenCalled();
});

test("blocked notifications are reported, not retried", async () => {
  setup({ permission: "denied" });
  expect(getPushSupport()).toBe("blocked");
  expect(await ensurePushSubscription({ vendorId: VENDOR })).toEqual({ enabled: false, reason: "blocked" });
  expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
});

test("iPhone in a browser tab must be opened from the Home Screen", async () => {
  ua("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148");
  setup({ permission: "default", standalone: false });
  expect(getPushSupport()).toBe("install-needed");
  expect(await ensurePushSubscription({ vendorId: VENDOR })).toEqual({ enabled: false, reason: "install-needed" });
  expect(window.Notification.requestPermission).not.toHaveBeenCalled();
});

test("iPhone Home Screen app can turn notifications on", async () => {
  ua("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148");
  setup({ permission: "default", standalone: true });
  expect(getPushSupport()).toBe("off");
  expect(await ensurePushSubscription({ vendorId: VENDOR })).toEqual({ enabled: true });
});

test("server device count is read from the status endpoint", async () => {
  expect(await serverPushDevices()).toEqual({ configured: true, devices: 2 });
  vendorApi.getVendorPushStatus.mockRejectedValueOnce(new Error("down"));
  expect(await serverPushDevices()).toEqual({ configured: true, devices: null });
});