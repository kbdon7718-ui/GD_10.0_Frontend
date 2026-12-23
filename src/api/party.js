import { getAppScope } from "../config/appConfig";
import { encodeId, getData, postData, withScope } from "./domain";

// Compatibility wrapper for the legacy party routes used by PartyManager.
export async function listPartySales(companyId = getAppScope().company_id, options) {
  const response = await getData(`/api/party/list/${encodeId(companyId)}`, undefined, options);
  return Array.isArray(response?.data) ? response.data : Array.isArray(response) ? response : [];
}

export const createPartySale = (payload = {}, options) =>
  postData("/api/party/add", withScope(payload), options);

// Component-friendly aliases.
export const listParties = listPartySales;
export const createParty = createPartySale;
