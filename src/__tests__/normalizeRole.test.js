import { describe, it, expect } from "vitest";
import { normalizeRole } from "../utils/authContext.jsx";

// Unit tests for the pure role-normalization helper (task 7.9, Req 4.1).
// The property-based coverage (Property 6) lives in a separate test (task 7.10);
// these are concrete examples and edge cases.
describe("normalizeRole", () => {
  it("normalizes recognized roles, the legacy alias, and invalid input", () => {
    const cases = [
      ["owner", "owner"],
      ["ADMIN", "admin"],
      [" Vendor ", "vendor"],
      ["MaNaGeR", "manager"],
      ["\tGODAM\n", "owner"],
      ["superuser", "owner"],
      [null, "owner"],
    ];

    for (const [rawRole, expected] of cases) {
      expect(normalizeRole(rawRole)).toBe(expected);
    }
  });
});
