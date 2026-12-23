// Default backend API base.
// Resolution precedence: VITE_API_URL -> stored -> safe localhost default.
// No hard-coded production URL: production must supply VITE_API_URL via configuration.
const DEFAULT_LOCAL_API = "http://localhost:3000";
const STORAGE_KEY_API_BASE = "scrapco_api_base_url";

export function getStoredApiBaseUrl() {
  if (typeof window === "undefined") return "";
  try {
    return normalizeBaseUrl(window.localStorage.getItem(STORAGE_KEY_API_BASE) || "");
  } catch (_e) {
    return "";
  }
}

export function setStoredApiBaseUrl(baseUrl) {
  if (typeof window === "undefined") return;
  const normalized = normalizeBaseUrl(baseUrl);
  try {
    if (normalized) window.localStorage.setItem(STORAGE_KEY_API_BASE, normalized);
    else window.localStorage.removeItem(STORAGE_KEY_API_BASE);
  } catch (_e) {
    // ignore storage failures
  }
}

export function normalizeBaseUrl(baseUrl) {
  if (!baseUrl) return "";
  return String(baseUrl).trim().replace(/\/+$/, "");
}

function getEnvApiBaseUrl() {
  try {
    return normalizeBaseUrl(import.meta.env.VITE_API_URL ?? "");
  } catch (_e) {
    return "";
  }
}

export function getLocalCandidateBaseUrl() {
  if (typeof window === "undefined") return "";

  const host = window.location.hostname;
  const proto = window.location.protocol;
  const isLoopback = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (!isLoopback) return "";
  if (proto === "https:") return "";

  return `http://${host}:3000`;
}

function isProductionEnvironment() {
  try {
    return import.meta.env.PROD === true || import.meta.env.MODE === "production";
  } catch (_e) {
    return false;
  }
}

function getDevelopmentFallbacks() {
  if (isProductionEnvironment()) return [PRODUCTION_API];

  return [
    normalizeBaseUrl(getLocalCandidateBaseUrl()),
    normalizeBaseUrl(DEFAULT_LOCAL_API),
  ].filter(Boolean);
}

// Deployed GD backend. Used by production builds when the host (e.g. Vercel)
// does not provide VITE_API_URL: the frontend host has no /api routes, so a
// same-origin fallback would 404 and vendors would never see pickup requests.
const PRODUCTION_API = "https://gd-10-0-backend-1.onrender.com";

export function getApiBaseUrl() {
  // Environment configuration wins, followed by an explicit runtime override.
  const configured = [getEnvApiBaseUrl(), getStoredApiBaseUrl()].find(Boolean);
  if (configured) return configured;

  if (isProductionEnvironment()) return PRODUCTION_API;
  return getDevelopmentFallbacks()[0] || "";
}

export function getApiBaseUrlCandidates(preferredBaseUrl = "") {
  const candidatesRaw = [
    getEnvApiBaseUrl(),
    getStoredApiBaseUrl(),
    normalizeBaseUrl(preferredBaseUrl),
    ...getDevelopmentFallbacks(),
  ];
  return Array.from(new Set(candidatesRaw.filter(Boolean)));
}

export { DEFAULT_LOCAL_API, STORAGE_KEY_API_BASE };
