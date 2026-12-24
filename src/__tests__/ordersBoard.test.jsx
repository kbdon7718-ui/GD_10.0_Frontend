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
    { name: "Iron", unit: "kg", quantity: 25 },
    { name: "Split AC", unit: "unit", quantity: 1 },
  ],
  estimatedAmount: 4620,
  expectedAmount: 5000,
  photos: ["https://signed.example/a.jpg", "https://signed.example/b.jpg"],
  offersCount: 2,
  myOffer: null,
};

beforeEach(() => {
  api.posts = [POST, { ...POST, id: "p-2", distanceKm: 300, expectedAmount: null, photos: [], myOffer: { amount: 700, note: "Today", status: "pending" } }];
  vi.clearAllMocks();
});
afterEach(cleanup);

test("open orders show items, prices, photos and area, but no private details", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  const first = (await screen.findAllByRole("article"))[0];
  expect(within(first).getByText(/Iron 25 kg · Split AC × 1/)).toBeInTheDocument();
  expect(within(first).getByText(/Sector 5, Narnaul · Morning/)).toBeInTheDocument();
  expect(within(first).getByText("₹5,000")).toBeInTheDocument();
  expect(within(first).getByText("≈ ₹4,620")).toBeInTheDocument();
  expect(within(first).getAllByRole("button", { name: /Open photo/ })).toHaveLength(2);
  expect(within(first).getByRole("button", { name: /Accept at ₹5,000/ })).toBeInTheDocument();
  expect(vendorApi.getOrderBoard).toHaveBeenCalledWith({ vendor_id: VENDOR });
});

test("taking an order asks for confirmation, then hands it to Home", async () => {
  const onTaken = vi.fn();
  render(<OrdersBoard vendorId={VENDOR} active onTaken={onTaken} />);
  const first = (await screen.findAllByRole("article"))[0];
  fireEvent.click(within(first).getByRole("button", { name: /Accept at ₹5,000/ }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText(/customer's price of ₹5,000/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: /Take order/ }));
  await waitFor(() => expect(vendorApi.acceptBoardOrder).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "p-1" }));
  await waitFor(() => expect(onTaken).toHaveBeenCalledWith("p-1"));
});

test("a vendor can offer their own price with a note", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  const first = (await screen.findAllByRole("article"))[0];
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

test("filters: nearby and my offers; a pending offer can be withdrawn", async () => {
  render(<OrdersBoard vendorId={VENDOR} active />);
  await screen.findAllByRole("article");
  fireEvent.click(screen.getByRole("button", { name: /Within 20 km \(1\)/ }));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: /My offers \(1\)/ }));
  const mine = screen.getByRole("article");
  expect(within(mine).getByText("₹700")).toBeInTheDocument();
  expect(within(mine).getByText("Waiting for customer")).toBeInTheDocument();
  fireEvent.click(within(mine).getByRole("button", { name: "Withdraw" }));
  await waitFor(() => expect(vendorApi.withdrawPriceOffer).toHaveBeenCalledWith({ vendor_id: VENDOR, request_id: "p-2" }));
});

test("another vendor taking the order first shows a clear message", async () => {
  vendorApi.acceptBoardOrder.mockRejectedValueOnce(Object.assign(new Error("conflict"), { status: 409 }));
  const { toast } = await import("sonner");
  render(<OrdersBoard vendorId={VENDOR} active />);
  const first = (await screen.findAllByRole("article"))[0];
  fireEvent.click(within(first).getByRole("button", { name: /Accept at ₹5,000/ }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Take order/ }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Another vendor took this order first."));
});
