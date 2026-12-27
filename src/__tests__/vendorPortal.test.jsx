import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const VENDOR = "11111111-1111-4111-8111-111111111111";
const PAPER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const api = vi.hoisted(() => ({
  pickups: { active: [], history: [], available: true },
  offers: [],
}));

vi.mock("../api/vendor", () => ({
  getVendorDashboardData: vi.fn(async () => ({
    vendor: { vendor_id: VENDOR, vendor_name: "Ramesh Traders", vendor_type: "kabadiwala" },
    vendorProfile: { vendor_id: VENDOR, email: "ramesh@example.com", phone: "999", role: "vendor" },
    ledger: [{ date: "2026-01-02", type: "purchase", description: "Paper (10kg)", amount: 300, balance: -300 }],
    outstanding: -300,
    rates: [{ scrap_type_id: PAPER, material_type: "Paper", effective_rate: 30 }],
  })),
  getPendingVendorOffers: vi.fn(async () => api.offers),
  getVendorPickups: vi.fn(async () => api.pickups),
  acceptVendorOffer: vi.fn(async () => ({})),
  rejectVendorOffer: vi.fn(async () => ({})),
  markVendorOnTheWay: vi.fn(async () => ({})),
  markVendorPickupDone: vi.fn(async () => ({})),
  sendVendorLiveLocation: vi.fn(async () => ({})),
  setVendorAvailability: vi.fn(async () => ({})),
  getVendorOfferReceiverUrl: () => "https://backend.example.com/api/offer",
  getOrderBoard: vi.fn(async () => ({ posts: [], radiusKm: 1000 })),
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

import * as vendorApi from "../api/vendor";
import { VendorDashboard } from "../components/vendor/VendorDashboard";
import { ThemeProvider } from "../utils/themeContext";

beforeEach(() => {
  window.localStorage.clear();
  window.matchMedia = vi.fn(() => ({
    matches: false,
    media: "",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  api.offers = [];
  api.pickups = { active: [], history: [], available: true };
  vi.clearAllMocks();
});
afterEach(cleanup);

const renderPortal = () =>
  render(
    <ThemeProvider>
      <VendorDashboard />
    </ThemeProvider>
  );

test("a new request shows readable details and moves to Active after accepting", async () => {
  api.offers = [
    {
      request_id: "req-1",
      scrap_summary: "Paper: 12",
      customer_email: "customer@example.com",
      latitude: 28.6,
      longitude: 77.2,
      received_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 120000).toISOString(),
    },
  ];
  renderPortal();

  const dialog = await screen.findByRole("dialog", {}, { timeout: 6000 });
  expect(dialog).toHaveTextContent("customer@example.com");
  expect(dialog).toHaveTextContent("Paper");
  expect(dialog).toHaveTextContent("12 kg");
  expect(document.body.textContent).not.toMatch(/1111-4111|req-1/);

  fireEvent.click(within(dialog).getByRole("button", { name: /Accept pickup/ }));
  await waitFor(() => expect(vendorApi.acceptVendorOffer).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "req-1" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 3000 });
  expect(await screen.findByRole("button", { name: /Start trip/ })).toBeInTheDocument();
});

test("active and history lists come from the server", async () => {
  api.pickups = {
    available: true,
    active: [{ request_id: "p-1", status: "on_the_way", scrap_type: "Iron", estimated_quantity: 20, customer_name: "Sita" }],
    history: [
      { request_id: "p-2", status: "completed", scrap_type: "Paper", estimated_quantity: 5, customer_name: "Ravi", completed_at: new Date().toISOString() },
      { request_id: "p-3", status: "cancelled", scrap_type: "Plastic", customer_email: "x@example.com", cancel_reason: "Not at home" },
    ],
  };
  renderPortal();

  fireEvent.click(await screen.findByRole("button", { name: /Active/ }));
  expect(await screen.findByText("Sita")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Complete pickup/ })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /History/ }));
  expect(screen.getByText("Ravi")).toBeInTheDocument();
  expect(screen.getByText("Cancelled")).toBeInTheDocument();
  expect(screen.getByText("Reason: Not at home")).toBeInTheDocument();
});
test("home stays simple: no duplicate stat tiles, and the greeting only speaks up when needed", async () => {
  renderPortal();
  await screen.findByText("Ramesh Traders");
  expect(screen.queryByText("New requests")).toBeNull();
  expect(screen.queryByText("Active pickups")).toBeNull();
  expect(screen.queryByText("Done today")).toBeNull();
  expect(screen.queryByText(/New requests will ring/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
  expect(screen.getByRole("switch", { name: /Online/ })).toBeInTheDocument();
});
test("the greeting asks the vendor to go online when offline", async () => {
  renderPortal();
  fireEvent.click(await screen.findByRole("switch", { name: /Online/ }));
  expect(await screen.findByText(/You are offline\. Turn on to get pickup requests\./)).toBeInTheDocument();
});

test("going offline stops showing requests and tells the server", async () => {
  api.offers = [{ request_id: "req-9", scrap_type: "Paper", received_at: new Date().toISOString() }];
  renderPortal();
  const dialog = await screen.findByRole("dialog", {}, { timeout: 6000 });
  fireEvent.click(within(dialog).getAllByRole("button", { name: "Close" })[0]);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // The request stays in the list until the vendor goes offline.
  fireEvent.click(screen.getByRole("button", { name: /Requests/ }));
  expect(screen.getByRole("button", { name: /Review and accept/ })).toBeInTheDocument();

  const toggle = screen.getByRole("switch", { name: /Online/ });
  expect(toggle).toHaveAttribute("aria-checked", "true");
  fireEvent.click(toggle);
  await waitFor(() => expect(vendorApi.setVendorAvailability).toHaveBeenLastCalledWith({ vendor_id: VENDOR, available: false }));
  await waitFor(() => expect(screen.getByRole("switch", { name: /Offline/ })).toHaveAttribute("aria-checked", "false"));
  await waitFor(() => expect(screen.queryByRole("button", { name: /Review and accept/ })).toBeNull());
  expect(screen.getByText("You are offline")).toBeInTheDocument();
});

test("balances say who owes whom and no vendor id is shown", async () => {
  renderPortal();
  fireEvent.click(await screen.findByRole("button", { name: /Sales, payments and rates/ }));
  expect(await screen.findAllByText("Due to you")).not.toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Profile" }));
  expect(screen.queryByText(VENDOR)).toBeNull();
  expect(screen.getByText("ramesh@example.com")).toBeInTheDocument();
});

test("Start trip tells the server (kept alive) and opens Google Maps as a link, without replacing the app", async () => {
  api.pickups = {
    available: true,
    active: [{ request_id: "p-1", status: "assigned", scrap_type: "Iron", estimated_quantity: 20, customer_name: "Sita", latitude: 28.6, longitude: 77.2 }],
    history: [],
  };
  const opened = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    opened.push({ href: this.href, target: this.target, rel: this.rel });
  });
  const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
  renderPortal();
  fireEvent.click(await screen.findByRole("button", { name: /Active/ }, { timeout: 6000 }));
  fireEvent.click(await screen.findByRole("button", { name: /Start trip/ }, { timeout: 6000 }));
  await waitFor(() =>
    expect(vendorApi.markVendorOnTheWay).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "p-1" }, { keepalive: true })
  );
  expect(opened).toHaveLength(1);
  expect(opened[0].href).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/);
  expect(opened[0].href).toContain("destination=28.6%2C77.2");
  expect(opened[0].target).toBe("_blank");
  expect(opened[0].rel).toContain("noopener");
  expect(openSpy).not.toHaveBeenCalled();
  click.mockRestore();
  openSpy.mockRestore();
});

test("coming back from another app refreshes requests and pickups straight away", async () => {
  renderPortal();
  await screen.findByText(/No new requests right now/, {}, { timeout: 6000 });
  const pickupsBefore = vendorApi.getVendorPickups.mock.calls.length;
  const offersBefore = vendorApi.getPendingVendorOffers.mock.calls.length;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await waitFor(() => expect(vendorApi.getVendorPickups.mock.calls.length).toBeGreaterThan(pickupsBefore));
  expect(vendorApi.getPendingVendorOffers.mock.calls.length).toBeGreaterThan(offersBefore);
});