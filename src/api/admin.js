import apiClient from "../utils/apiClient";
import { deleteData, encodeId, getData, postData, unwrap } from "./domain";

export function getAdminRequestOptions(devAdminBypass = false) {
  return devAdminBypass
    ? { auth: false, headers: { "x-dev-admin": "1" } }
    : undefined;
}

export async function listAdminProfiles(params = {}, options) {
  const response = await getData("/api/admin/profiles", params, options);
  return Array.isArray(response?.profiles) ? response.profiles : Array.isArray(response) ? response : [];
}

export async function listAdminVendors(options) {
  const response = await getData("/api/admin/vendors", undefined, options);
  return Array.isArray(response?.vendors) ? response.vendors : Array.isArray(response) ? response : [];
}

export async function listAdminAudit(params = {}, options) {
  const response = await getData("/api/admin/audit", params, options);
  return Array.isArray(response?.audit) ? response.audit : Array.isArray(response) ? response : [];
}

export async function getAdminDashboardData(options) {
  const [profiles, vendors, audit] = await Promise.all([
    listAdminProfiles({ limit: 300 }, options),
    listAdminVendors(options),
    listAdminAudit({ limit: 100 }, options),
  ]);
  return { profiles, vendors, audit };
}

export const createAdminUser = (payload, options) => postData("/api/admin/users", payload, options);
export const updateAdminUser = async (id, payload, options) =>
  unwrap(await apiClient.request(`/api/admin/users/${encodeId(id)}`, { ...options, method: "PATCH", body: payload }));
export const deleteAdminUser = (id, options) => deleteData(`/api/admin/users/${encodeId(id)}`, options);
