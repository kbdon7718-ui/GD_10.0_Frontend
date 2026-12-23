import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock the supabase client so getAccessToken() and request() can run without a
// real session. Individual tests override getSession as needed.
const getSessionMock = vi.fn(async () => ({ data: { session: null } }));
vi.mock("../utils/supabaseClient", () => ({
  supabase: { auth: { getSession: (...a) => getSessionMock(...a) } },
}));

import {
  buildUrl,
  resolveBaseUrl,
  normalizeError,
  ApiError,
  request,
  setAuthClearHandler,
} from "../utils/apiClient";

describe("API client helpers", () => {
  it("normalizes URL joins, query strings, and empty segments", () => {
    const cases = [
      ["http://x.com///", "///users", "http://x.com/users"],
      ["http://x.com", "/api/expenses?limit=5", "http://x.com/api/expenses?limit=5"],
      ["", "/users", "/users"],
      ["http://x.com", "", "http://x.com"],
    ];

    for (const [base, path, expected] of cases) {
      expect(buildUrl(base, path)).toBe(expected);
    }
  });

  it("resolves the first configured base URL and trims trailing slashes", () => {
    const cases = [
      [["http://env/", "http://stored", "http://default"], "http://env"],
      [["", "http://stored/", "http://default"], "http://stored"],
      [["", "", "http://default/"], "http://default"],
      [["", "", ""], ""],
    ];

    for (const [args, expected] of cases) {
      expect(resolveBaseUrl(...args)).toBe(expected);
    }
  });

  it("prefers server messages and otherwise uses a deterministic fallback", () => {
    const cases = [
      [403, { success: false, error: { message: "Forbidden here" } }, "Forbidden here"],
      [422, { message: "Invalid" }, "Invalid"],
      [500, {}, "Internal server error"],
    ];

    for (const [status, body, message] of cases) {
      const error = normalizeError(status, body);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status, message });
    }
  });
});

describe("request 401 handling", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    getSessionMock.mockResolvedValue({
      data: { session: { access_token: "tok123" } },
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    setAuthClearHandler(null);
    vi.clearAllMocks();
  });

  it("invokes the auth-clear handler exactly once and throws ApiError on 401", async () => {
    const handler = vi.fn();
    setAuthClearHandler(handler);

    global.fetch = vi.fn(async () => ({
      ok: false,
      status: 401,
      headers: { get: () => "application/json" },
      json: async () => ({ error: "Token expired" }),
    }));

    await expect(request("/api/secure")).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Token expired",
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("sets the bearer header only for authenticated requests", async () => {
    const cases = [
      { auth: true, status: 200, expected: "Bearer tok123" },
      { auth: false, status: 204, expected: undefined },
    ];

    for (const { auth, status, expected } of cases) {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        status,
        headers: { get: () => (status === 200 ? "application/json" : "") },
        ...(status === 200 && { json: async () => ({ ok: true }) }),
      }));
      global.fetch = fetchMock;

      await request(auth ? "/api/data" : "/api/public", { auth });

      const [, init] = fetchMock.mock.calls[0];
      expect(init.headers.Authorization).toBe(expected);
    }
  });
});
