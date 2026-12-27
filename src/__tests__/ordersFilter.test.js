import {
  DEFAULT_FILTERS,
  activeChips,
  applyFilters,
  clearAll,
  clearChip,
  countActive,
  loadFilters,
  sanitizeFilters,
  saveFilters,
} from "../components/vendor/ordersFilter";

const NOW = Date.parse("2026-12-24T12:00:00");
const mins = (m) => new Date(NOW - m * 60000).toISOString();

const POSTS = [
  { id: "a", createdAt: mins(25), timeSlot: "Morning", area: "Sector 5, Narnaul", distanceKm: 2.4, estimatedAmount: 1600, expectedAmount: 1800, photos: ["u1"], myOffer: null,
    items: [{ name: "Iron", category: "recyclables" }, { name: "Single Door Fridge", category: "large_appliances" }] },
  { id: "b", createdAt: mins(4), timeSlot: "Evening", area: "Nayi Basti, Singhana", distanceKm: 18.7, estimatedAmount: 150, expectedAmount: null, photos: [], myOffer: { amount: 160, status: "pending" },
    items: [{ name: "Cardboard", category: "recyclables" }] },
  { id: "c", createdAt: mins(180), timeSlot: "Afternoon", area: "Civil Lines, Gorakhpur", distanceKm: 410, estimatedAmount: 1840, expectedAmount: 2500, photos: ["u2"], myOffer: null,
    items: [{ name: "Laptop", category: "e_waste" }] },
  { id: "d", createdAt: mins(60 * 30), timeSlot: "Morning", area: "Main Bazaar, Narnaul", distanceKm: null, estimatedAmount: 2000, expectedAmount: 2200, photos: ["u3"], myOffer: { amount: 100, status: "withdrawn" },
    items: [{ name: "Bike", category: "vehicles" }] },
];
const ids = (filters) => applyFilters(POSTS, filters, NOW).map((p) => p.id);

test("default shows everything, nearest first, unknown distance last", () => {
  expect(ids(DEFAULT_FILTERS)).toEqual(["a", "b", "c", "d"]);
  expect(countActive(DEFAULT_FILTERS)).toBe(0);
});

test("sorting by newest and by highest price", () => {
  expect(ids({ sort: "newest" })).toEqual(["b", "a", "c", "d"]);
  expect(ids({ sort: "price" })).toEqual(["c", "d", "a", "b"]);
});

test("distance hides posts that are too far or whose distance is unknown", () => {
  expect(ids({ maxKm: 5 })).toEqual(["a"]);
  expect(ids({ maxKm: 20 })).toEqual(["a", "b"]);
  expect(ids({ maxKm: 300 })).toEqual(["a", "b"]);
});

test("scrap type: any selected category matches", () => {
  expect(ids({ categories: ["e_waste"] })).toEqual(["c"]);
  expect(ids({ categories: ["recyclables", "vehicles"] })).toEqual(["a", "b", "d"]);
});

test("search matches item names and the area, ignoring case", () => {
  expect(ids({ search: "fridge" })).toEqual(["a"]);
  expect(ids({ search: "NARNAUL" })).toEqual(["a", "d"]);
  expect(ids({ search: "nothing like this" })).toEqual([]);
});

test("price: customer set a price / open to offers / minimum amount", () => {
  expect(ids({ price: "set" })).toEqual(["a", "c", "d"]);
  expect(ids({ price: "open" })).toEqual(["b"]);
  expect(ids({ minAmount: "2000" })).toEqual(["c", "d"]);
  expect(ids({ minAmount: "100" })).toEqual(["a", "b", "c", "d"]);
});

test("pickup time slot, posted time and photos", () => {
  expect(ids({ slot: "morning" })).toEqual(["a", "d"]);
  expect(ids({ posted: "1h" })).toEqual(["a", "b"]);
  expect(ids({ posted: "today" })).toEqual(["a", "b", "c"]);
  expect(ids({ posted: "3d" })).toEqual(["a", "b", "c", "d"]);
  expect(ids({ photosOnly: true })).toEqual(["a", "c", "d"]);
});

test("show: my offers ignores withdrawn offers", () => {
  expect(ids({ show: "mine" })).toEqual(["b"]);
  expect(ids({ show: "new" })).toEqual(["a", "c", "d"]);
});

test("filters combine", () => {
  expect(ids({ categories: ["recyclables"], maxKm: 20, photosOnly: true })).toEqual(["a"]);
  expect(ids({ categories: ["e_waste"], maxKm: 5 })).toEqual([]);
});

test("each active filter becomes one removable chip", () => {
  const f = sanitizeFilters({ maxKm: 20, categories: ["recyclables", "vehicles"], minAmount: "500", photosOnly: true, show: "mine", sort: "price" });
  expect(activeChips(f).map((c) => c.label)).toEqual(["Within 20 km", "Paper, plastic & metal", "Vehicles", "At least ₹500", "My offers", "With photos"]);
  expect(countActive(f)).toBe(6);
  const noCar = clearChip(f, "category:vehicles");
  expect(noCar.categories).toEqual(["recyclables"]);
  expect(clearChip(f, "maxKm").maxKm).toBe(0);
  const cleared = clearAll(f);
  expect(countActive(cleared)).toBe(0);
  expect(cleared.sort).toBe("price"); // the sort order is kept
});

test("invalid or tampered values fall back to safe defaults", () => {
  const f = sanitizeFilters({ sort: "hack", maxKm: 7, categories: ["x", "e_waste"], price: 9, minAmount: "-5", slot: "night", posted: "?", show: 1, photosOnly: "yes", search: 5 });
  expect(f).toEqual({ ...DEFAULT_FILTERS, categories: ["e_waste"] });
});

test("filters are remembered on this device", () => {
  window.localStorage.clear();
  expect(loadFilters()).toEqual({ ...DEFAULT_FILTERS });
  saveFilters({ maxKm: 50, categories: ["vehicles"], sort: "newest" });
  expect(loadFilters()).toMatchObject({ maxKm: 50, categories: ["vehicles"], sort: "newest" });
  window.localStorage.setItem("gtc:orders-filter", "not json");
  expect(loadFilters()).toEqual({ ...DEFAULT_FILTERS });
});
