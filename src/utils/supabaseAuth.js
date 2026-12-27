import { supabase } from "./supabaseClient";
import { getMyApplication } from "../api/partner";

const normalizeRole = (role) => {
  const r = String(role || "").toLowerCase();
  if (r === "admin") return "admin";
  if (r === "vendor") return "vendor";
  if (r === "applicant") return "applicant";
  if (r === "godam") return "owner";
  if (r === "manager") return "manager";
  return "owner";
};

const getProfileRole = async (userId) => {
  // Common schemas:
  // - profiles.id = auth.users.id
  // - profiles.user_id = auth.users.id
  // We try both to avoid hard coupling.
  const tryById = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (tryById?.data?.role) return normalizeRole(tryById.data.role);

  const tryByUserId = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  if (tryByUserId?.data?.role) return normalizeRole(tryByUserId.data.role);

  // If profile exists but role is empty, default owner.
  if (tryById?.data || tryByUserId?.data) return "owner";

  // No profile yet: a self-registered vendor waiting for staff review.
  try {
    const application = await getMyApplication();
    if (application) return "applicant";
  } catch (_e) {
    // fall through: treat as no profile
  }

  return null;
};

function friendlyAuthError(error) {
  const message = String(error?.message || "");
  if (/invalid login credentials/i.test(message)) {
    return "Wrong email or password. Please check and try again.";
  }
  if (/email not confirmed/i.test(message)) return "Your email is not confirmed yet. Check your inbox for the confirmation link.";
  if (/failed to fetch|network/i.test(message)) return "No internet connection. Please try again.";
  return message || "Login failed";
}

/**
 * Login helper per your spec:
 * - Accepts identifier (email or phone) and password
 * - Detects if identifier contains '@'
 * - Uses supabase.auth.signInWithPassword()
 * - After login, fetches user profile from 'profiles'
 * - Returns role and a redirect hint based on role
 */
export async function loginWithIdentifier(identifier, password) {
  const id = String(identifier || "").trim();
  const pass = String(password || "");

  if (!id || !pass) {
    return { ok: false, error: "Enter your email address and password" };
  }

  if (!id.includes("@")) {
    return { ok: false, error: "Sign in with your email address" };
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email: id.toLowerCase(), password: pass });

  if (error) {
    return { ok: false, error: friendlyAuthError(error) };
  }

  const user = data?.user;
  if (!user?.id) {
    return { ok: false, error: "Login failed" };
  }

  const role = await getProfileRole(user.id);
  if (!role) {
    await supabase.auth.signOut().catch(() => {});
    return { ok: false, error: "This account has no access yet. Contact your administrator." };
  }

  const redirectTo = role === "admin" ? "admin" : role === "vendor" || role === "manager" ? "vendor" : "owner";
  return { ok: true, role, redirectTo, user };
}

export async function logoutSupabase() {
  await supabase.auth.signOut();
}

export async function getCurrentSession() {
  const { data } = await supabase.auth.getSession();
  return data?.session || null;
}

export async function getCurrentRoleFromProfile() {
  // The stored session already knows the user id, so no network call is needed for it.
  // (getUser() asks the server, which fails right after the phone wakes up.)
  const { data: stored } = await supabase.auth.getSession();
  let userId = stored?.session?.user?.id;
  if (!userId) {
    const { data } = await supabase.auth.getUser();
    userId = data?.user?.id;
  }
  if (!userId) return null;
  return await getProfileRole(userId);
}
