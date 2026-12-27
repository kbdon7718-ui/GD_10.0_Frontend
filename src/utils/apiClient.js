// Central API_Client: the single entry point for all GD_Backend calls.
//
// Responsibilities (see design "API Client Layer"):
// - Resolve base URL via getApiBaseUrl() and join it with the request path using
//   exactly one separating slash.
// - Inject the Supabase bearer token on authenticated requests.
// - Normalize non-2xx responses into a thrown ApiError { status, message, details }.
// - Invoke a registered auth-clear handler on 401 (exactly once) before throwing.
//
// The pure helpers (buildUrl, resolveBaseUrl, normalizeError) have no side effects
// so they can be exercised directly by property-based tests (tasks 7.2-7.5).
//
// Framework-agnostic: this is a plain module usable from any React component.

import { getApiBaseUrl, normalizeBaseUrl, DEFAULT_LOCAL_API } from "./apiBaseUrl";
import { supabase } from "./supabaseClient";

/**
 * Normalized error thrown by the API client on any non-2xx response.
 */
export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.message = message;
    this.details = details;
  }
}

// -----------------------------------------------------------------------------
// Pure helpers (no side effects — safe for property tests)
// -----------------------------------------------------------------------------

/**
 * Resolve the effective base URL from the documented precedence:
 *   env (VITE_API_URL) -> stored override -> configured default.
 *
 * Each candidate is normalized (trimmed, trailing slashes stripped). The first
 * non-empty candidate wins, so a hard-coded localhost/default value is never
 * returned when any configured value (env or stored) is present.
 *
 * @param {string} [env] - Environment-configured base URL.
 * @param {string} [stored] - Runtime/stored override base URL.
 * @param {string} [defaultUrl] - Documented default (empty or dev localhost).
 * @returns {string} The resolved, normalized base URL (may be empty).
 */
export function resolveBaseUrl(env, stored, defaultUrl = "") {
  const candidates = [env, stored, defaultUrl].map((c) => normalizeBaseUrl(c || ""));
  for (const candidate of candidates) {
    if (candidate) return candidate;
  }
  return "";
}

/**
 * Join a base URL and a request path with exactly one separating slash.
 * Preserves the path (including any leading segment) and query string.
 *
 * @param {string} base - Base URL (may have trailing slashes).
 * @param {string} path - Request path (may or may not start with "/").
 * @returns {string} The joined URL.
 */
export function buildUrl(base, path) {
  const b = String(base ?? "");
  const p = String(path ?? "");
  if (!b) return p;
  if (!p) return b;
  return `${b.replace(/\/+$/, "")}/${p.replace(/^\/+/, "")}`;
}

// Backwards-compatible alias.
export const joinUrl = buildUrl;

// Deterministic status-based default messages used when the server does not
// provide an error/message field.
const STATUS_MESSAGES = {
  400: "Bad request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not found",
  409: "Conflict",
  422: "Unprocessable entity",
  429: "Too many requests",
  500: "Internal server error",
  502: "Bad gateway",
  503: "Service unavailable",
  504: "Gateway timeout",
};

/**
 * Deterministic default message for a status code with no server-provided message.
 * @param {number} status
 * @returns {string}
 */
export function defaultMessageForStatus(status) {
  if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
  if (status >= 500) return "Server error";
  if (status >= 400) return "Request error";
  return `Request failed with status ${status}`;
}

function firstNonEmptyString(...values) {
  for (const v of values) {
    if (typeof v === "string") {
      const trimmed = v.trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
}

/**
 * Normalize a non-2xx response into an ApiError.
 *
 * The message prefers a server-provided field, in order:
 *   body.error (string) -> body.message (string) -> body.error.message (nested,
 *   from the standard `{ success:false, error:{ message } }` envelope) ->
 *   a deterministic status-based default.
 * `status` always equals the response status.
 *
 * @param {number} status - The HTTP response status.
 * @param {*} body - The parsed response body (object, string, or null).
 * @returns {ApiError}
 */
export function normalizeError(status, body) {
  const isObj = body && typeof body === "object";
  const serverMessage = firstNonEmptyString(
    isObj && typeof body.error === "string" ? body.error : "",
    isObj && typeof body.message === "string" ? body.message : "",
    isObj && body.error && typeof body.error === "object"
      ? body.error.message
      : ""
  );

  const message = serverMessage || defaultMessageForStatus(status);
  return new ApiError(status, message, body ?? null);
}

// -----------------------------------------------------------------------------
// Auth-clear (401) handler registry
// -----------------------------------------------------------------------------

// Registered by authContext (task 7.9). Invoked once on a 401 to clear the
// local session and route to Login.
let authClearHandler = null;

/**
 * Register a handler invoked when the API client receives a 401 response.
 * Passing null (or a non-function) clears the registration.
 * @param {(() => void) | null} fn
 */
export function setAuthClearHandler(fn) {
  authClearHandler = typeof fn === "function" ? fn : null;
}

// Backwards-compatible alias for the auth-clear registry.
export const setUnauthorizedHandler = setAuthClearHandler;

// -----------------------------------------------------------------------------
// Request execution
// -----------------------------------------------------------------------------

/**
 * Read the current Supabase access token from the active session.
 * Returns null when there is no session/token.
 */
async function getAccessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch (_e) {
    return null;
  }
}

/**
 * Perform an HTTP request against the backend.
 *
 * @param {string} path - Request path (may or may not start with "/").
 * @param {object} [options]
 * @param {string} [options.method="GET"]
 * @param {*} [options.body] - Request body; plain objects are JSON-serialized.
 * @param {boolean} [options.auth=true] - Attach the Supabase bearer token.
 * @param {AbortSignal} [options.signal]
 * @param {object} [options.headers] - Additional headers.
 * @returns {Promise<*>} Parsed response data (JSON when available, else text/null).
 */
export async function request(
  path,
  { method = "GET", body, auth = true, signal, headers = {}, keepalive = false } = {}
) {
  const url = buildUrl(getApiBaseUrl(), path);

  const finalHeaders = { ...headers };

  let payload = body;
  const isPlainBody =
    body !== undefined &&
    body !== null &&
    !(typeof FormData !== "undefined" && body instanceof FormData) &&
    !(typeof Blob !== "undefined" && body instanceof Blob) &&
    typeof body !== "string";

  if (isPlainBody) {
    payload = JSON.stringify(body);
    if (!hasHeader(finalHeaders, "content-type")) {
      finalHeaders["Content-Type"] = "application/json";
    }
  }

  if (auth) {
    const token = await getAccessToken();
    if (token) {
      finalHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  const response = await fetch(url, {
    method,
    headers: finalHeaders,
    body: payload,
    signal,
    // Lets a request finish even if the page is put to sleep right after (for example
    // when the vendor switches to Google Maps); only set for small status updates.
    ...(keepalive ? { keepalive: true } : {}),
  });

  const data = await parseBody(response);

  if (!response.ok) {
    if (response.status === 401 && authClearHandler) {
      // Invoke the registered auth-clear handler exactly once, then still throw.
      authClearHandler();
    }
    throw normalizeError(response.status, data);
  }

  return data;
}

function hasHeader(headers, name) {
  return Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase());
}

async function parseBody(response) {
  // 204 No Content and empty bodies.
  if (response.status === 204) return null;

  const contentType =
    (response.headers && typeof response.headers.get === "function"
      ? response.headers.get("content-type")
      : "") || "";

  try {
    if (contentType.includes("application/json")) {
      return await response.json();
    }
    const text = await response.text();
    if (!text) return null;
    // Best-effort JSON parse for servers that omit the header.
    try {
      return JSON.parse(text);
    } catch (_e) {
      return text;
    }
  } catch (_e) {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Convenience helpers
// -----------------------------------------------------------------------------

export function get(path, opts = {}) {
  return request(path, { ...opts, method: "GET" });
}

export function post(path, body, opts = {}) {
  return request(path, { ...opts, method: "POST", body });
}

export function put(path, body, opts = {}) {
  return request(path, { ...opts, method: "PUT", body });
}

export function del(path, opts = {}) {
  return request(path, { ...opts, method: "DELETE" });
}

// Documented default base URL (dev localhost only; empty in production unless
// VITE_API_URL / stored override is configured). Re-exported for callers/tests.
export { DEFAULT_LOCAL_API };

const apiClient = {
  request,
  get,
  post,
  put,
  del,
  buildUrl,
  resolveBaseUrl,
  normalizeError,
  setAuthClearHandler,
  setUnauthorizedHandler,
  ApiError,
};

export default apiClient;
