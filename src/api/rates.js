import { deleteData, encodeId, getData, postData } from "./domain";

export const addMaterial = (payload, options) => postData("/api/rates/add-material", payload, options);
export const listGlobalRates = (options) => getData("/api/rates/global", {}, options);
export const updateGlobalRate = (payload, options) => postData("/api/rates/update-global", payload, options);
export const addRateVendor = (payload, options) => postData("/api/rates/add-vendor", payload, options);
export const setVendorRate = (payload, options) => postData("/api/rates/set-vendor-rate", payload, options);
export const updateVendorRate = (payload, options) => postData("/api/rates/update-vendor", payload, options);
export const listVendorsWithRates = (options) => getData("/api/rates/vendors-with-rates", {}, options);
export const deleteMaterial = (id, options) => deleteData(`/api/rates/delete-material/${encodeId(id)}`, options);
export const deleteRateVendor = (id, options) => deleteData(`/api/rates/delete-vendor/${encodeId(id)}`, options);