import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const VENDOR = "11111111-1111-4111-8111-111111111111";

const api = vi.hoisted(() => ({ posts: [] }));

vi.mock("../api/vendor", () => ({
  getOrderBoard: vi.fn(async () => ({ posts: api.posts, radiusKm: 1000 })),
  acceptBoardOrder: vi.fn(async () => ({ success: true })),
  sendPriceOffer: vi.fn(async () => ({ success: true })),
  withdrawPriceOffer: vi.fn(async () => ({ success: true })),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import * as vendorApi from "../api/vendor";
import OrdersBoard from "../components/vendor/OrdersBoard";

const POST = {
  id: "p-1",
  status: "open",
  createdAt: new Date(Date.now() - 5 * 60000).toISOString(),
  timeSlot: "Morning",
  area: "Sector 5, Narnaul",
  distanceKm: 3.2,
  items: [
    { name: "Iron", unit: "kg", quantity: 25, category: "recyclables" },
    { name: "Split AC", unit: "unit", quantity: 1, category: "large_appliances" },
  ],
  estimatedAmount: 4620,
  expectedAmount: 5000,
  photos: ["https://signed.example/a.jpg", "https://signed.example/b.jpg"],
  offersCount: 2,
  myOffer: null,
};
const POST_2 = {
  ...POST,
  id: "p-2",
  area: "Civil Lines, Gorakhpur",
  distanceKm: 300,
  items: [{ name: "Laptop", unit: "unit", quantity: 3, category: "e_waste" }],
  expectedAmount: null,
  estimatedAmount: 1200,
  photos: [],
  offersCount: 0,
  myOffer: { amount: 700, note: "Today", status: "pending" },
};

beforeEach(() => {
  window.localStorage.clear();
  api.posts = [POST, POST_2];
  vi.clearAllMocks();
});
afterEach(cleanup);

const posts = () => screen.findAllByRole("article");
const openFilter = async () => {
  fireEvent.click(await screen.findByRole("button", { name: /^Filter orders/ }));
  return screen.findByRole("dialog");
};

test("the feed shows each order like a post: place, photos, price, items and no private details", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  const first = (await posts())[0];
  expect(within(first).getByText("Sector 5, Narnaul")).toBeInTheDocument();
  expect(within(first).getByText(/3\.2 km away/)).toBeInTheDocument();
  expect(within(first).getByText("₹5,000")).toBeInTheDocument();
  expect(within(first).getByText("customer asks")).toBeInTheDocument();
  expect(within(first).getByText("2 offers so far")).toBeInTheDocument();
  expect(within(first).getByText(/Iron 25 kg · Split AC × 1/)).toBeInTheDocument();
  expect(within(first).getByText(/Morning pickup · ScrapCo rate ≈ ₹4,620/)).toBeInTheDocument();
  expect(within(first).getAllByRole("button", { name: /Open photo/ })).toHaveLength(2);
  expect(within(first).getByRole("button", { name: /Accept at ₹5,000/ })).toBeInTheDocument();
  expect(screen.getByText("2 orders · nearest first")).toBeInTheDocument();
  expect(vendorApi.getOrderBoard).toHaveBeenCalledWith({ vendor_id: VENDOR });
});

test("an order without photos shows its item pictures instead", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  const second = (await posts())[1];
  expect(within(second).queryByRole("button", { name: /Open photo/ })).toBeNull();
  expect(within(second).getByText("No photos added")).toBeInTheDocument();
  expect(within(second).getByText("Open to offers")).toBeInTheDocument();
});

test("taking an order asks for confirmation, then hands it to Home", async () => {
  const onTaken = vi.fn();
  render(<OrdersBoard vendorId={VENDOR} active onTaken={onTaken} />);
  const first = (await posts())[0];
  fireEvent.click(within(first).getByRole("button", { name: /Accept at ₹5,000/ }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText(/customer's price of ₹5,000/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: /Take order/ }));
  await waitFor(() => expect(vendorApi.acceptBoardOrder).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "p-1" }));
  await waitFor(() => expect(onTaken).toHaveBeenCalledWith("p-1"));
});

test("a vendor can offer their own price with a note", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  const first = (await posts())[0];
  fireEvent.click(within(first).getByRole("button", { name: /Make offer/ }));
  const dialog = await screen.findByRole("dialog");
  const price = within(dialog).getByLabelText("Your price in rupees");
  fireEvent.change(price, { target: { value: "4,800 rs" } });
  expect(price).toHaveValue("4800");
  fireEvent.change(within(dialog).getByPlaceholderText(/I can come today/), { target: { value: "Can come by 5 PM" } });
  fireEvent.click(within(dialog).getByRole("button", { name: /Send offer/ }));
  await waitFor(() =>
    expect(vendorApi.sendPriceOffer).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "p-1", amount: 4800, note: "Can come by 5 PM" })
  );
});

test("a pending offer is shown on the post and can be withdrawn", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  const second = (await posts())[1];
  expect(within(second).getByText("₹700")).toBeInTheDocument();
  expect(within(second).getByText("Waiting for the customer")).toBeInTheDocument();
  fireEvent.click(within(second).getByRole("button", { name: "Withdraw" }));
  await waitFor(() => expect(vendorApi.withdrawPriceOffer).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "p-2" }));
});

test("filter sheet: distance narrows the feed, shows a removable chip and a live count", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  await posts();
  const sheet = await openFilter();
  expect(within(sheet).getByRole("button", { name: "Show 2 orders" })).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "20 km" }));
  expect(within(sheet).getByRole("button", { name: "Show 1 order" })).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Show 1 order" }));

  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
  expect(screen.getByText("1 order of 2 · nearest first")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Filter orders, 1 active" })).toBeInTheDocument();
  expect(JSON.parse(window.localStorage.getItem("gtc:orders-filter")).maxKm).toBe(20);

  fireEvent.click(screen.getByRole("button", { name: "Remove filter Within 20 km" }));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
});

test("filter sheet: scrap type, my offers and sort order", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  await posts();
  let sheet = await openFilter();
  fireEvent.click(within(sheet).getByRole("button", { name: "E-waste" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Show 1 order" }));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
  expect(within(screen.getByRole("article")).getByText("Civil Lines, Gorakhpur")).toBeInTheDocument();

  sheet = await openFilter();
  fireEvent.click(within(sheet).getByRole("button", { name: "Reset" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "My offers" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Newest" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Show 1 order" }));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
  expect(screen.getByText("1 order of 2 · newest first")).toBeInTheDocument();
});

test("filters that hide everything explain why and can be cleared", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  await posts();
  const sheet = await openFilter();
  fireEvent.change(within(sheet).getByPlaceholderText("Search item or area"), { target: { value: "zzz" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Show 0 orders" }));
  expect(await screen.findByText("No orders match your filters")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
});

test("filters are remembered the next time Orders opens", async () => {
  window.localStorage.setItem("gtc:orders-filter", JSON.stringify({ maxKm: 5, sort: "newest" }));
  render(<OrdersBoard vendorId={VENDOR} active />);
  // Only the 3.2 km order is within 5 km, and the newest-first order is remembered too.
  expect(await screen.findAllByRole("article")).toHaveLength(1);
  expect(screen.getByText("1 order of 2 · newest first")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove filter Within 5 km" })).toBeInTheDocument();
});

test("another vendor taking the order first shows a clear message", async () => {
  vendorApi.acceptBoardOrder.mockRejectedValueOnce(Object.assign(new Error("conflict"), { status: 409 }));
  const { toast } = await import("sonner");
  render(<OrdersBoard vendorId={VENDOR} active />);
  const first = (await posts())[0];
  fireEvent.click(within(first).getByRole("button", { name: /Accept at ₹5,000/ }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Take order/ }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Another vendor took this order first."));
});
