import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  getCurrentRoleFromProfile,
  getCurrentSession,
  loginWithIdentifier,
  logoutSupabase,
} from "./supabaseAuth";
import { supabase } from "./supabaseClient";
import { setAuthClearHandler } from "./apiClient";

const AuthContext = createContext(undefined);

/**
 * Pure, case-insensitive normalization of a raw role string coming from
 * Supabase `profiles`.
 *
 * Rules (see design Property 6 / Req 4.1):
 *   - `godam`  -> `owner`   (legacy alias preserved so existing accounts keep working)
 *   - `admin` / `vendor` / `manager` / `owner` -> preserved as-is
 *   - empty / unknown / null -> the documented default: `owner`
 *
 * The default is `owner` to preserve the pre-modernization behavior (the prior
 * inline normalizer defaulted empty/unrecognized roles to `owner`), keeping the
 * output within the set of recognized roles. This function is side-effect free
 * so it can be exercised directly by the role-normalization property test.
 *
 * @param {string|null|undefined} rawRole
 * @returns {"owner"|"manager"|"vendor"|"admin"}
 */
export function normalizeRole(rawRole) {
  const r = String(rawRole ?? "").trim().toLowerCase();
  if (r === "godam") return "owner";
  if (r === "admin") return "admin";
  if (r === "vendor") return "vendor";
  if (r === "applicant") return "applicant";
  if (r === "manager") return "manager";
  if (r === "owner") return "owner";
  // Empty / unknown -> documented default (preserves existing behavior).
  return "owner";
}

// The last role that was read successfully is kept on this phone. It only decides which
// screen opens first; the server still checks every request. This lets the app open
// straight away when the phone has no signal for a moment (for example right after
// coming back from Google Maps) instead of showing a blank page.
const KNOWN_ROLES = ["owner", "manager", "vendor", "admin", "applicant"];
const ROLE_CACHE_PREFIX = "gtc:role:";

export function readCachedRole(userId) {
  try {
    const value = userId ? localStorage.getItem(ROLE_CACHE_PREFIX + userId) : null;
    return KNOWN_ROLES.includes(value) ? value : null;
  } catch (_e) {
    return null;
  }
}

export function writeCachedRole(userId, role) {
  try {
    if (userId && KNOWN_ROLES.includes(role)) localStorage.setItem(ROLE_CACHE_PREFIX + userId, role);
  } catch (_e) {}
}

function clearCachedRoles() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(ROLE_CACHE_PREFIX))
      .forEach((key) => localStorage.removeItem(key));
  } catch (_e) {}
}

/** The signed-in user's role: from the server when possible, else the remembered one, else null. */
async function resolveRole(sess) {
  const userId = sess?.user?.id;
  try {
    const fresh = await getCurrentRoleFromProfile();
    if (fresh != null) {
      const role = normalizeRole(fresh);
      writeCachedRole(userId, role);
      return role;
    }
  } catch (_e) {
    // offline or the server is waking up: fall back below
  }
  return readCachedRole(userId);
}

/**
 * Read the current Supabase access token from the active session.
 * Returns null when there is no session/token (or on any lookup error).
 * @returns {Promise<string|null>}
 */
export async function getAccessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch (_e) {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [role, setRole] = useState(null);
  const [roleOverride, setRoleOverride] = useState(null);
  const [devAdminBypass, setDevAdminBypass] = useState(false);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const bypass = localStorage.getItem("scrapco_dev_admin_bypass") === "1";
        if (bypass) setDevAdminBypass(true);

        const sess = await getCurrentSession();
        if (!mounted) return;
        setSession(sess);

        const storedOverride = localStorage.getItem("scrapco_role_override");
        if (storedOverride) setRoleOverride(storedOverride);

        if (sess) {
          const r = await resolveRole(sess);
          if (!mounted) return;
          // null means "could not be read yet"; the screen below says so and keeps retrying.
          setRole(r);
        } else {
          setRole(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, []);

  // A signed-in user whose role could not be read is retried in the background: with growing
  // pauses, and straight away when the app comes back to the front or the internet returns.
  useEffect(() => {
    if (!session || role || devAdminBypass) return undefined;
    let stopped = false;
    let attempt = 0;
    let timer = null;
    const run = async () => {
      const next = await resolveRole(session);
      if (stopped) return;
      if (next) setRole(next);
      else schedule();
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(run, Math.min(30000, 2000 * 2 ** attempt));
      attempt += 1;
    };
    const wake = () => {
      if (document.visibilityState === "hidden") return;
      clearTimeout(timer);
      run();
    };
    schedule();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [session, role, devAdminBypass]);

  // For the "Try again" button on the recovery screen.
  const refreshRole = useCallback(async () => {
    if (!session) return null;
    const next = await resolveRole(session);
    if (next) setRole(next);
    return next;
  }, [session]);

  // Register the API_Client auth-clear handler so a 401 from GD_Backend clears
  // the local Supabase session and returns the user to Login. This mirrors the
  // sign-out / disableDevAdminBypass flow used by logout().
  useEffect(() => {
    const clearAuth = () => {
      // Fire-and-forget the Supabase sign-out; state reset happens immediately
      // so routing falls back to Login on the next render.
      Promise.resolve(logoutSupabase()).catch(() => {});
      setSession(null);
      setRole(null);
      localStorage.removeItem("scrapco_role_override");
      setRoleOverride(null);
      localStorage.removeItem("scrapco_dev_admin_bypass");
      setDevAdminBypass(false);
    };

    setAuthClearHandler(clearAuth);
    return () => setAuthClearHandler(null);
  }, []);

  // The login form tracks its own "signing in" state. Flipping the global
  // `loading` flag here would unmount <Login/> mid-request and wipe what the
  // user typed (and the error message) after a failed attempt.
  const login = async (identifier, password, { expectedRole = null } = {}) => {
    const result = await loginWithIdentifier(identifier, password);
    if (!result.ok) return result;

    // Reject a wrong-role account before it becomes the active session, so the
    // user stays on the login form instead of being dropped into another dashboard.
    if (expectedRole && normalizeRole(result.role) !== expectedRole) {
      await logoutSupabase().catch(() => {});
      return { ok: false, error: "This account is not an admin. Use the normal login instead." };
    }

    // refresh session + role after login
    const sess = await getCurrentSession();
    setSession(sess);
    setRole(result.role == null ? null : normalizeRole(result.role));
    if (result.role != null) writeCachedRole(sess?.user?.id, normalizeRole(result.role));

    // Clear any stale override when logging in fresh
    localStorage.removeItem("scrapco_role_override");
    setRoleOverride(null);

    // Also clear dev admin bypass on real login
    localStorage.removeItem("scrapco_dev_admin_bypass");
    setDevAdminBypass(false);
    return result;
  };

  const logout = async () => {
    setLoading(true);
    try {
      await logoutSupabase();
      clearCachedRoles();
      setSession(null);
      setRole(null);
      localStorage.removeItem("scrapco_role_override");
      setRoleOverride(null);
      localStorage.removeItem("scrapco_dev_admin_bypass");
      setDevAdminBypass(false);
      // Don't reset welcome; user asked "after welcome" flow.
    } finally {
      setLoading(false);
    }
  };

  const enableDevAdminBypass = () => {
    localStorage.setItem("scrapco_dev_admin_bypass", "1");
    setDevAdminBypass(true);
  };

  const disableDevAdminBypass = () => {
    localStorage.removeItem("scrapco_dev_admin_bypass");
    setDevAdminBypass(false);
  };

  const setRoleClient = (nextRole) => {
    const next = String(nextRole || "").toLowerCase();

    // Only allow switching between owner and manager as a UI convenience.
    const baseRole = String(role || "").toLowerCase();
    const allowed = ["owner", "manager"];
    if (!allowed.includes(next)) return;
    if (!allowed.includes(baseRole)) return;

    localStorage.setItem("scrapco_role_override", next);
    setRoleOverride(next);
  };

  const effectiveRole = useMemo(() => {
    if (devAdminBypass) return "admin";

    const baseRole = String(role || "").toLowerCase();
    const override = String(roleOverride || "").toLowerCase();

    if (baseRole === "owner" && (override === "owner" || override === "manager")) {
      return override;
    }

    if (baseRole === "manager" && (override === "owner" || override === "manager")) {
      return override;
    }

    return role;
  }, [role, roleOverride, devAdminBypass]);

  const user = useMemo(() => {
    const u = session?.user;
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      role: effectiveRole,
    };
  }, [session, effectiveRole]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role: effectiveRole,
        loading,
        login,
        logout,
        setRole: setRoleClient,
        refreshRole,
        enableDevAdminBypass,
        disableDevAdminBypass,
        devAdminBypass,
        isAuthenticated: !!session || devAdminBypass,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
