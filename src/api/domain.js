import apiClient from "../utils/apiClient";
import { getAppScope } from "../config/appConfig";

const compact = (values = {}) => Object.fromEntries(
  Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== "")
);

export function withScope(values = {}) {
  return compact({ ...getAppScope(), ...compact(values) });
}

export function appendQuery(path, params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(compact(params))) {
    if (Array.isArray(value)) value.forEach((item) => search.append(key, item));
    else search.set(key, value);
  }
  const query = search.toString();
  return query ? `${path}${path.includes("?") ? "&" : "?"}${query}` : path;
}

export function unwrap(response) {
  if (response && typeof response === "object" && response.success === true && "data" in response) {
    return response.data;
  }
  return response;
}

export async function getData(path, params, options) {
  return unwrap(await apiClient.get(appendQuery(path, params), options));
}

export async function postData(path, body, options) {
  return unwrap(await apiClient.post(path, body, options));
}

export async function putData(path, body, options) {
  return unwrap(await apiClient.put(path, body, options));
}

export async function deleteData(path, options) {
  return unwrap(await apiClient.del(path, options));
}

export const encodeId = (id) => encodeURIComponent(String(id));