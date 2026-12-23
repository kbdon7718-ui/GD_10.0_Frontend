import { encodeId, getData, postData, withScope } from "./domain";

export const createMaalIn = (payload = {}, options) =>
  postData("/api/maalin", withScope(payload), options);
export const addMaalInItems = (id, items, options) =>
  postData(`/api/maalin/${encodeId(id)}/items`, Array.isArray(items) ? { items } : items, options);
export const listMaalIn = (params = {}, options) =>
  getData("/api/maalin/list", withScope(params), options);
export const getMaalIn = (id, options) =>
  getData(`/api/maalin/${encodeId(id)}`, {}, options);
export const approveMaalIn = (id, payload, options) =>
  postData(`/api/maalin/${encodeId(id)}/approve`, payload, options);