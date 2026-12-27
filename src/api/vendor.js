import { getApiBaseUrl } from "../utils/apiBaseUrl";
import { buildUrl } from "../utils/apiClient";
import { getData, postData, withScope } from "./domain";

export async function getVendorProfile(options) {
  const response = await getData("/api/vendor/me", undefined, options);
  return { vendor: response?.vendor || null, profile: response?.profile || null };
}

export async function getVendorLedger(params = {}, options) {
  const response = await getData("/api/vendor/ledger", withScope(params), options);
  return {
    ledger: Array.isArray(response?.ledger) ? response.ledger : [],
    outstanding: Number(response?.outstanding || 0),
  };
}

export async function getVendorRates(options) {
  const response = await getData("/api/vendor/rates", undefined, options);
  return Array.isArray(response?.rates) ? response.rates : Array.isArray(response) ? response : [];
}

export async function getVendorDashboardData(options) {
  const [{ vendor, profile }, ledgerData, rates] = await Promise.all([
    getVendorProfile(options),
    getVendorLedger({}, options),
    getVendorRates(options),
  ]);
  return { vendor, vendorProfile: profile, ...ledgerData, rates };
}

export async function getPendingVendorOffers(vendorId, options) {
  const response = await getData("/api/vendor/pending-offers", { vendor_id: vendorId }, options);
  return Array.isArray(response?.offers) ? response.offers : Array.isArray(response) ? response : [];
}

/** Accepted (active) and finished (history) pickups for the signed-in vendor. */
export async function getVendorPickups(options) {
  const response = await getData("/api/vendor/pickups", undefined, options);
  return {
    active: Array.isArray(response?.active) ? response.active : [],
    history: Array.isArray(response?.history) ? response.history : [],
    available: response?.available !== false,
  };
}

export const sendVendorLiveLocation = (payload, options) =>
  postData("/api/vendor/live-location", payload, options);
export const acceptVendorOffer = (payload, options) => postData("/api/vendor/accept", payload, options);
export const rejectVendorOffer = (payload, options) => postData("/api/vendor/reject", payload, options);
export const markVendorOnTheWay = (payload, options) => postData("/api/vendor/on-the-way", payload, options);
export const markVendorPickupDone = (payload, options) => postData("/api/vendor/pickup-done", payload, options);
export const completeVendorPickup = (payload, options) => postData("/api/vendor/complete", payload, options);
export const setVendorAvailability = (payload, options) => postData("/api/vendor/availability", payload, options);
/** Open orders nobody has taken yet (no customer name, phone or full address). */
export async function getOrderBoard(payload, options) {
  const response = await postData("/api/vendor/board", payload, options);
  return {
    posts: Array.isArray(response?.posts) ? response.posts : [],
    radiusKm: response?.radiusKm ?? null,
  };
}
export const acceptBoardOrder = (payload, options) => postData("/api/vendor/board/accept", payload, options);
export const sendPriceOffer = (payload, options) => postData("/api/vendor/bids", payload, options);
export const withdrawPriceOffer = (payload, options) => postData("/api/vendor/bids/withdraw", payload, options);

export async function getVendorPushPublicKey(options) {
  const response = await getData("/api/vendor/push/public-key", undefined, options);
  return response?.publicKey || null;
}
export const subscribeVendorPush = (payload, options) =>
  postData("/api/vendor/push/subscribe", payload, options);
/** How many of this vendor's devices the server can push to. */
export async function getVendorPushStatus(options) {
  return getData("/api/vendor/push/status", undefined, options);
}
/** Sends a test notification to this vendor's own devices. */
export const sendVendorTestPush = (options) => postData("/api/vendor/push/test", {}, options);

export const getVendorOfferReceiverUrl = () => buildUrl(getApiBaseUrl(), "/api/offer");
