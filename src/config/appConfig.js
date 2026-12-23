const SCOPE_KEYS = {
  company_id: ["scrapco_company_id", "company_id"],
  godown_id: ["scrapco_godown_id", "godown_id"],
};

// Non-secret business-data scope. These are tenant scope identifiers (not
// credentials) and act as a last-resort default so owner/manager/dashboard
// requests always carry a valid company_id/godown_id even if VITE_* env vars
// and localStorage are both empty. Override via VITE_COMPANY_ID/VITE_GODOWN_ID
// (see .env.local) or the AppConfig context.
const DEFAULT_SCOPE = {
  company_id: "2f762c5e-5274-4a65-aa66-15a7642a1608",
  godown_id: "fbf61954-4d32-4cb4-92ea-d0fe3be01311",
};

const normalize = (value) => String(value ?? "").trim();

function envScope() {
  try {
    // Access each key directly so Vite can statically inline the value in both
    // dev and production builds (indirect `import.meta.env` access is not
    // reliably replaced).
    return {
      company_id: normalize(import.meta.env?.VITE_COMPANY_ID),
      godown_id: normalize(import.meta.env?.VITE_GODOWN_ID),
    };
  } catch (_error) {
    return { company_id: "", godown_id: "" };
  }
}

function storedValue(keys) {
  if (typeof window === "undefined") return "";
  try {
    for (const key of keys) {
      const value = normalize(window.localStorage.getItem(key));
      if (value) return value;
    }
  } catch (_error) {
    // Storage is optional; environment configuration still works.
  }
  return "";
}

export function loadAppScope() {
  const configured = envScope();
  return {
    company_id:
      configured.company_id ||
      storedValue(SCOPE_KEYS.company_id) ||
      DEFAULT_SCOPE.company_id,
    godown_id:
      configured.godown_id ||
      storedValue(SCOPE_KEYS.godown_id) ||
      DEFAULT_SCOPE.godown_id,
  };
}

let currentScope = loadAppScope();

export function getAppScope() {
  return { ...currentScope };
}

export function setAppScope(scope = {}, { persist = false } = {}) {
  currentScope = {
    company_id: normalize(scope.company_id ?? currentScope.company_id),
    godown_id: normalize(scope.godown_id ?? currentScope.godown_id),
  };
  if (persist && typeof window !== "undefined") {
    for (const key of Object.keys(SCOPE_KEYS)) {
      try {
        const storageKey = SCOPE_KEYS[key][0];
        if (currentScope[key]) window.localStorage.setItem(storageKey, currentScope[key]);
        else window.localStorage.removeItem(storageKey);
      } catch (_error) { /* storage is optional */ }
    }
  }
  return getAppScope();
}

export { SCOPE_KEYS };