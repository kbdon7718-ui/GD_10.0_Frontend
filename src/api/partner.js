import apiClient from "../utils/apiClient";

/** Public vendor sign-up. Resolves { status, email }; throws ApiError with a friendly message. */
export async function applyAsVendor(payload) {
  const response = await apiClient.post("/api/partner/apply", payload, { auth: false });
  return response?.application || null;
}

/** The signed-in applicant's own application, or null when there is none. */
export async function getMyApplication() {
  try {
    const response = await apiClient.get("/api/partner/application");
    return response?.application || null;
  } catch (err) {
    if (err?.status === 404) return null;
    throw err;
  }
}
