import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const VENDOR = "11111111-1111-4111-8111-111111111111";

const api = vi.hoisted(() => ({
  pickups: { active: [], history: [], available: true },
  offers: [],
}));

vi.mock("../api/vendor", () => ({
  getVendorDashboardData: vi.fn(async () => ({
    vendor: { vendor_id: VENDOR, vendor_name: "Ramesh Traders", vendor_type: "kabadiwala" },
    vendorProfile: { vendor_id: VENDOR, email: "ramesh@example.com", phone: "999", role: "vendor" },
    ledger: [],
    outstanding: 0,
    rates: [],
  })),
  getPendingVendorOffers: vi.fn(async () => api.offers),
  getVendorPickups: vi.fn(async () => api.pickups),
  getOrderBoard: vi.fn(async () => ({ posts: [], radiusKm: 1000 })),
  acceptVendorOffer: vi.fn(async () => ({})),
  rejectVendorOffer: vi.fn(async () => ({})),
  markVendorOnTheWay: vi.fn(async () => ({})),
  markVendorPickupDone: vi.fn(async () => ({})),
  sendVendorLiveLocation: vi.fn(async () => ({})),
  setVendorAvailability: vi.fn(async () => ({})),
  getVendorOfferReceiverUrl: () => "https://backend.example.com/api/offer",
}));
vi.mock("../utils/authContext", () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock("../utils/pushNotifications", () => ({
  ensurePushSubscription: vi.fn(async () => ({ enabled: true })),
  syncPushSubscription: vi.fn(async () => ({ enabled: true })),
  getPushSupport: vi.fn(() => "on"),
  hasLocalSubscription: vi.fn(async () => true),
  serverPushDevices: vi.fn(async () => ({ configured: true, devices: 1 })),
  sendTestPush: vi.fn(async () => ({ enabled: true, devices: 1, sent: 1 })),
  PUSH_REASON_TEXT: {},
}));
vi.mock("../utils/vendorAlerts", () => ({
  notify: vi.fn(),
  startRinging: vi.fn(),
  stopRinging: vi.fn(),
  stopAllRinging: vi.fn(),
  primeAlerts: vi.fn(),
  playTune: vi.fn(),
  isSoundOn: vi.fn(() => true),
  setSoundOn: vi.fn(),
  notificationPermission: vi.fn(() => "default"),
}));

import * as alerts from "../utils/vendorAlerts";
import * as push from "../utils/pushNotifications";
import { VendorDashboard } from "../components/vendor/VendorDashboard";
import { ThemeProvider } from "../utils/themeContext";

const OFFER = { request_id: "req-1", scrap_type: "Paper", customer_name: "Asha", received_at: new Date().toISOString() };
const JOB = { request_id: "job-7", status: "assigned", customer_name: "Meena", scrap_type: "Iron", address: "Sector 5, Narnaul" };

beforeEach(() => {
  window.localStorage.clear();
  window.matchMedia = vi.fn(() => ({
    matches: false, media: "", addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
  }));
  api.offers = [];
  api.pickups = { active: [], history: [], available: true };
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const renderPortal = () => render(<ThemeProvider><VendorDashboard /></ThemeProvider>);

test("a new request announces itself and rings until the vendor answers", async () => {
  api.offers = [OFFER];
  renderPortal();
  const dialog = await screen.findByRole("dialog", {}, { timeout: 6000 });
  await waitFor(() => expect(alerts.startRinging).toHaveBeenCalledWith("offer:req-1"));
  expect(alerts.notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "request", title: "New pickup request" }));
  fireEvent.click(within(dialog).getByRole("button", { name: /Accept pickup/ }));
  await waitFor(() => expect(alerts.stopRinging).toHaveBeenCalledWith("offer:req-1"));
});

test("a request that vanishes unanswered tells the vendor it was closed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  api.offers = [OFFER];
  renderPortal();
  await screen.findByRole("dialog", {}, { timeout: 6000 });
  api.offers = [];
  await act(async () => {
    await vi.advanceTimersByTimeAsync(8500);
  });
  await waitFor(() => expect(alerts.notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "warn", title: "Request closed" })));
  expect(alerts.stopRinging).toHaveBeenCalledWith("offer:req-1");
});

test("a pickup assigned elsewhere (customer chose you) is announced and opens Active", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  renderPortal();
  await screen.findByText(/No new requests right now/);
  api.pickups = { active: [JOB], history: [], available: true };
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30500);
  });
  await waitFor(() =>
    expect(alerts.notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "success", title: "New pickup assigned to you" }))
  );
  expect(await screen.findByText(/Call the customer to confirm/)).toBeInTheDocument();
});

test("a pickup cancelled by the customer is announced", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  api.pickups = { active: [JOB], history: [], available: true };
  renderPortal();
  expect(await screen.findByText(/Call the customer to confirm/)).toBeInTheDocument();
  api.pickups = { active: [], history: [{ ...JOB, status: "cancelled", cancelled_at: new Date().toISOString() }], available: true };
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30500);
  });
  await waitFor(() =>
    expect(alerts.notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "warn", title: "Pickup cancelled by the customer" }))
  );
});

test("Profile has an alert sound switch", async () => {
  renderPortal();
  fireEvent.click(await screen.findByRole("button", { name: "Profile" }));
  const sw = screen.getByRole("switch", { name: "Alert sound" });
  expect(sw).toHaveAttribute("aria-checked", "true");
  fireEvent.click(sw);
  expect(alerts.setSoundOn).toHaveBeenCalledWith(false);
  expect(sw).toHaveAttribute("aria-checked", "false");
});

test("on app start the phone is quietly re-registered for push", async () => {
  renderPortal();
  await screen.findByText(/No new requests right now/);
  await waitFor(() => expect(push.syncPushSubscription).toHaveBeenCalledWith(VENDOR));
});

test("Profile shows notifications as on and can send a test notification", async () => {
  renderPortal();
  fireEvent.click(await screen.findByRole("button", { name: "Profile" }));
  expect(await screen.findByText(/On\. You get new requests even when the app is closed/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Send test notification/ }));
  await waitFor(() => expect(push.sendTestPush).toHaveBeenCalled());
});

test("Profile offers a Fix button when permission is given but the phone is not registered", async () => {
  push.hasLocalSubscription.mockResolvedValueOnce(false);
  renderPortal();
  fireEvent.click(await screen.findByRole("button", { name: "Profile" }));
  expect(await screen.findByText(/not registered with the server yet/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Fix" }));
  await waitFor(() => expect(push.ensurePushSubscription).toHaveBeenCalledWith({ vendorId: VENDOR, prompt: true }));
});

test("Profile explains how to get notifications on an iPhone browser tab", async () => {
  push.getPushSupport.mockReturnValue("install-needed");
  push.PUSH_REASON_TEXT["install-needed"] = "Open GTC from its Home Screen icon.";
  renderPortal();
  fireEvent.click(await screen.findByRole("button", { name: "Profile" }));
  expect(await screen.findAllByText(/Open GTC from its Home Screen icon/)).not.toHaveLength(0);
  push.getPushSupport.mockReturnValue("on");
});