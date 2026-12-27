/*
 * Filtering and sorting for the open orders feed. Pure functions, no React.
 * A post looks like: { id, createdAt, timeSlot, area, distanceKm, items:[{name,unit,quantity,category}],
 * estimatedAmount, expectedAmount, photos:[], offersCount, myOffer }.
 */

export const CATEGORY_LABELS = {
  recyclables: "Paper, plastic & metal",
  large_appliances: "Large appliances",
  small_appliances: "Small appliances",
  e_waste: "E-waste",
  vehicles: "Vehicles",
};

export const SORTS = [
  { value: "nearest", label: "Nearest" },
  { value: "newest", label: "Newest" },
  { value: "price", label: "Highest price" },
];
export const DISTANCES = [5, 20, 50, 100, 300];
export const SLOTS = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
];
export const POSTED = [
  { value: "1h", label: "Last hour" },
  { value: "today", label: "Today" },
  { value: "3d", label: "Last 3 days" },
];
export const SHOW = [
  { value: "all", label: "All orders" },
  { value: "new", label: "No offer from me" },
  { value: "mine", label: "My offers" },
];

export const DEFAULT_FILTERS = Object.freeze({
  sort: "nearest",
  maxKm: 0, // 0 = any distance
  categories: [],
  search: "",
  price: "any", // any | set | open
  minAmount: "",
  slot: "any",
  posted: "any",
  show: "all",
  photosOnly: false,
});

const STORAGE_KEY = "gtc:orders-filter";
const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** Keep only valid values (stored or user-typed filters can never break the feed). */
export function sanitizeFilters(raw) {
  const f = raw && typeof raw === "object" ? raw : {};
  const maxKm = Number(f.maxKm);
  return {
    sort: oneOf(f.sort, SORTS.map((s) => s.value), DEFAULT_FILTERS.sort),
    maxKm: DISTANCES.includes(maxKm) ? maxKm : 0,
    categories: Array.isArray(f.categories) ? f.categories.filter((c) => c in CATEGORY_LABELS) : [],
    search: typeof f.search === "string" ? f.search.slice(0, 60) : "",
    price: oneOf(f.price, ["any", "set", "open"], "any"),
    minAmount: /^\d{1,8}$/.test(String(f.minAmount ?? "")) ? String(f.minAmount) : "",
    slot: oneOf(f.slot, ["any", ...SLOTS.map((s) => s.value)], "any"),
    posted: oneOf(f.posted, ["any", ...POSTED.map((s) => s.value)], "any"),
    show: oneOf(f.show, SHOW.map((s) => s.value), "all"),
    photosOnly: f.photosOnly === true,
  };
}

export function loadFilters() {
  try {
    return sanitizeFilters(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null"));
  } catch (_e) {
    return sanitizeFilters(null);
  }
}

export function saveFilters(filters) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeFilters(filters)));
  } catch (_e) {}
}

const hasOffer = (post) => Boolean(post.myOffer && post.myOffer.status !== "withdrawn");
const priceOf = (post) => Number(post.expectedAmount ?? post.estimatedAmount ?? 0) || 0;

export function applyFilters(posts, filters, now = Date.now()) {
  const f = sanitizeFilters(filters);
  const q = f.search.trim().toLowerCase();
  const min = Number(f.minAmount) || 0;

  const list = (posts || []).filter((p) => {
    if (f.maxKm > 0 && !(p.distanceKm != null && p.distanceKm <= f.maxKm)) return false;
    if (f.categories.length && !(p.items || []).some((it) => f.categories.includes(it.category))) return false;
    if (q) {
      const haystack = [p.area, ...(p.items || []).map((it) => it.name)].join(" ").toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (f.price === "set" && p.expectedAmount == null) return false;
    if (f.price === "open" && p.expectedAmount != null) return false;
    if (min > 0 && priceOf(p) < min) return false;
    if (f.slot !== "any" && String(p.timeSlot || "").toLowerCase() !== f.slot) return false;
    if (f.posted !== "any") {
      const at = Date.parse(p.createdAt);
      if (!Number.isFinite(at)) return false;
      if (f.posted === "1h" && now - at > 3600 * 1000) return false;
      if (f.posted === "3d" && now - at > 72 * 3600 * 1000) return false;
      if (f.posted === "today" && new Date(at).toDateString() !== new Date(now).toDateString()) return false;
    }
    if (f.photosOnly && !(p.photos || []).length) return false;
    if (f.show === "mine" && !hasOffer(p)) return false;
    if (f.show === "new" && hasOffer(p)) return false;
    return true;
  });

  const byNewest = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (f.sort === "newest") return list.sort(byNewest);
  if (f.sort === "price") return list.sort((a, b) => priceOf(b) - priceOf(a) || byNewest(a, b));
  return list.sort((a, b) => {
    if (a.distanceKm == null && b.distanceKm == null) return byNewest(a, b);
    if (a.distanceKm == null) return 1;
    if (b.distanceKm == null) return -1;
    return a.distanceKm - b.distanceKm;
  });
}

const rupees = (n) => `₹${Math.round(Number(n)).toLocaleString("en-IN")}`;

/** One removable chip per active filter (sorting is not a filter). */
export function activeChips(filters) {
  const f = sanitizeFilters(filters);
  const chips = [];
  if (f.search.trim()) chips.push({ key: "search", label: `“${f.search.trim()}”` });
  if (f.maxKm) chips.push({ key: "maxKm", label: `Within ${f.maxKm} km` });
  for (const c of f.categories) chips.push({ key: `category:${c}`, label: CATEGORY_LABELS[c] });
  if (f.price === "set") chips.push({ key: "price", label: "Customer set a price" });
  if (f.price === "open") chips.push({ key: "price", label: "Open to offers" });
  if (f.minAmount) chips.push({ key: "minAmount", label: `At least ${rupees(f.minAmount)}` });
  if (f.slot !== "any") chips.push({ key: "slot", label: SLOTS.find((s) => s.value === f.slot).label });
  if (f.posted !== "any") chips.push({ key: "posted", label: POSTED.find((s) => s.value === f.posted).label });
  if (f.show !== "all") chips.push({ key: "show", label: SHOW.find((s) => s.value === f.show).label });
  if (f.photosOnly) chips.push({ key: "photosOnly", label: "With photos" });
  return chips;
}

export function countActive(filters) {
  return activeChips(filters).length;
}

/** The filters with one chip removed. */
export function clearChip(filters, key) {
  const f = sanitizeFilters(filters);
  if (key.startsWith("category:")) return { ...f, categories: f.categories.filter((c) => c !== key.slice(9)) };
  return { ...f, [key]: DEFAULT_FILTERS[key] };
}

/** Everything reset except the sort order. */
export function clearAll(filters) {
  return { ...DEFAULT_FILTERS, categories: [], sort: sanitizeFilters(filters).sort };
}
