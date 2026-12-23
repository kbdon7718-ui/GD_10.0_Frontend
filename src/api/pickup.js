import { getData, postData } from "./domain";

export async function listNearbyPickups(vendorId, radiusKm = 10, options) {
  const response = await getData(
    "/api/pickup/nearby",
    { vendor_id: vendorId, radius_km: radiusKm },
    options
  );
  return {
    pickups: Array.isArray(response?.pickups) ? response.pickups : Array.isArray(response) ? response : [],
    offline: Boolean(response?.offline),
  };
}

export const updatePickupVendorLocation = (payload, options) =>
  postData("/api/pickup/vendor-location", payload, options);
export const acceptPickup = (payload, options) =>
  postData("/api/pickup/accept", payload, options);
export const receivePickup = (payload, options) =>
  postData("/api/pickup/receive", payload, options);
