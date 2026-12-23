// Field readers for pickup offers / assigned pickups.
//
// The customer system and the backend use several names for the same data
// (scrap_type / scrapType, estimated_weight / estimated_quantity, ...), and
// scrap types sometimes arrive as raw ids. These helpers read every known shape
// and never return a raw id: the vendor only ever sees names, weights and
// customer name (or e-mail).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOpaqueId(value) {
  if (typeof value !== "string") return false;
  const v = value.trim();
  return UUID_RE.test(v) || /^[0-9a-f]{24,}$/i.test(v);
}

const hasText = (v) => v != null && typeof v !== "object" && String(v).trim() !== "";

function firstText(...values) {
  for (const v of values) if (hasText(v)) return String(v).trim();
  return "";
}

function toNumber(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** The pickup itself plus any wrapper objects it may be nested in. */
function sourcesOf(pickup) {
  if (!pickup || typeof pickup !== "object") return [];
  const out = [pickup];
  for (const key of ["raw", "pickup", "request", "data", "order"]) {
    const nested = pickup[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) out.push(nested);
  }
  if (pickup.raw?.pickup && typeof pickup.raw.pickup === "object") out.push(pickup.raw.pickup);
  return out;
}

export function getRequestId(pickup) {
  if (!pickup) return null;
  for (const s of sourcesOf(pickup)) {
    const id = s.request_id || s.requestId || s.pickup_id || s.pickupId || s.id;
    if (id) return String(id);
  }
  return null;
}

const ITEM_KEYS = ["pickup_items", "pickupItems", "items", "scrap_items", "scrapItems", "scraps", "scrap_types", "scrapTypes"];

/** "Newspaper: 8, Plastic" -> [{ scrap_type_name, estimated_quantity }] */
export function parseScrapSummary(summary) {
  if (typeof summary !== "string" || !summary.trim()) return [];
  return summary
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)(?:\s*:\s*([\d.]+)\s*(?:kg)?)?$/i);
      const qty = match?.[2] != null ? Number(match[2]) : null;
      return { scrap_type_name: (match?.[1] || part).trim(), estimated_quantity: Number.isFinite(qty) ? qty : null };
    })
    .filter((item) => item.scrap_type_name && !/^unknown$/i.test(item.scrap_type_name));
}

function itemsOf(source) {
  for (const key of ITEM_KEYS) {
    if (Array.isArray(source?.[key]) && source[key].length) return source[key];
  }
  return parseScrapSummary(source?.scrap_summary || source?.scrapSummary);
}

function readableName(value, names) {
  const text = firstText(value);
  if (!text) return "";
  if (!isOpaqueId(text)) return /^unknown$/i.test(text) ? "" : text;
  return names?.[text.toLowerCase()] || names?.[text] || "";
}

function itemLabel(item, names) {
  if (item == null) return "";
  if (typeof item !== "object") return readableName(item, names);
  const nested = item.scrap_types || item.scrap_type || item.scrapType;
  return readableName(
    firstText(
      item.scrap_type_name,
      item.scrapTypeName,
      item.material_type,
      item.material,
      item.scrap_name,
      item.name,
      nested && typeof nested === "object" ? firstText(nested.material_type, nested.name) : nested,
      item.scrap_type_id,
      item.scrapTypeId
    ),
    names
  );
}

/**
 * Readable scrap type(s) for a pickup. `names` is an optional
 * { [scrapTypeId]: materialName } lookup used to resolve raw ids.
 * Returns "" when nothing readable is available.
 */
export function getScrapLabel(pickup, names) {
  const labels = [];
  for (const s of sourcesOf(pickup)) {
    for (const item of itemsOf(s)) {
      const label = itemLabel(item, names);
      if (label) labels.push(label);
    }
    if (labels.length) break;

    const direct = readableName(
      firstText(s.scrap_type_name, s.scrapTypeName, s.scrap_name, s.material_type, s.material, s.scrap_type, s.scrapType, s.scrap_type_id),
      names
    );
    if (direct) {
      labels.push(direct);
      break;
    }
  }
  return [...new Set(labels.flatMap((l) => l.split(",").map((p) => p.trim()).filter(Boolean)))].join(", ");
}

/** Estimated quantity as a number (kg), or null when it was not provided. */
export function getEstimatedQty(pickup) {
  for (const s of sourcesOf(pickup)) {
    const direct = toNumber(
      s.estimated_quantity ?? s.estimated_qty ?? s.estimated_weight ?? s.estimatedWeight ?? s.estimated_weight_kg ?? s.weight ?? s.quantity ?? s.qty
    );
    if (direct != null) return direct;
    const items = itemsOf(s);
    let total = 0;
    let found = false;
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const q = toNumber(item.estimated_quantity ?? item.estimated_qty ?? item.estimated_weight ?? item.weight ?? item.quantity ?? item.qty);
      if (q != null) {
        total += q;
        found = true;
      }
    }
    if (found) return total;
  }
  return null;
}

export function getCustomer(pickup) {
  let name = "";
  let email = "";
  let phone = "";
  for (const s of sourcesOf(pickup)) {
    const c = s.customer && typeof s.customer === "object" ? s.customer : {};
    name = name || firstText(s.customer_name, s.customerName, c.name, c.full_name, s.user_name, s.full_name);
    email = email || firstText(s.customer_email, s.customerEmail, c.email, s.user_email, s.email);
    phone = phone || firstText(s.customer_phone, s.customerPhone, c.phone, s.contact_phone);
  }
  return { name, email, phone, display: name || email || "Customer" };
}

export function getAddress(pickup) {
  for (const s of sourcesOf(pickup)) {
    const a = firstText(s.address, s.pickup_address, s.areaLabel, s.locationLabel, s.location_address);
    if (a) return a;
  }
  return "";
}

export function getCoords(pickup) {
  for (const s of sourcesOf(pickup)) {
    const loc = s.location && typeof s.location === "object" ? s.location : {};
    const lat = toNumber(s.latitude ?? s.lat ?? loc.lat ?? loc.latitude);
    const lng = toNumber(s.longitude ?? s.lng ?? s.lon ?? loc.lng ?? loc.longitude);
    if (lat != null && lng != null) return { lat, lng };
  }
  return null;
}

export function getAmount(pickup) {
  for (const s of sourcesOf(pickup)) {
    const v = toNumber(s.amount ?? s.total_amount ?? s.totalAmount ?? s.estimated_amount);
    if (v != null) return v;
  }
  return null;
}

export function distanceKm(a, b) {
  if (!a || !b) return null;
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  return Number.isFinite(km) ? km : null;
}

export function getDistanceKm(pickup, from) {
  for (const s of sourcesOf(pickup)) {
    const n = toNumber(s.distance_km ?? s.distanceKm ?? s.distance);
    if (n != null) return n;
  }
  return distanceKm(from, getCoords(pickup));
}

export const SCRAP_FALLBACK = "Scrap (type not shared)";

export function formatWeight(qty) {
  if (qty == null) return "Not shared";
  const n = Number(qty);
  if (!Number.isFinite(n)) return "Not shared";
  return `${Number.isInteger(n) ? n : n.toFixed(1)} kg`;
}

export function formatDistance(km) {
  if (km == null || !Number.isFinite(Number(km))) return "—";
  const n = Number(km);
  if (n < 1) return `${Math.round(n * 1000)} m`;
  return `${n.toFixed(1)} km`;
}

export function formatMoney(value) {
  const n = Number(value);
  if (value == null || value === "" || !Number.isFinite(n)) return "";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** Map of scrapTypeId -> material name from the vendor rates list. */
export function buildScrapNameMap(rates) {
  const map = {};
  for (const r of Array.isArray(rates) ? rates : []) {
    if (r?.scrap_type_id && r?.material_type) map[String(r.scrap_type_id).toLowerCase()] = String(r.material_type);
  }
  return map;
}
