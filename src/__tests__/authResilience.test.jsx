import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const auth = vi.hoisted(() => ({ session: { user: { id: "u1", email: "v@example.com" } } }));

vi.mock("../utils/supabaseAuth", () => ({
  getCurrentSession: vi.fn(async () => auth.session),
  getCurrentRoleFromProfile: vi.fn(),
  loginWithIdentifier: vi.fn(),
  logoutSupabase: vi.fn(async () => {}),
}));
vi.mock("../utils/supabaseClient", () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: null } })) } } }));

import * as supabaseAuth from "../utils/supabaseAuth";
import { AuthProvider, useAuth } from "../utils/authContext";

function Probe() {
  const { role, loading, refreshRole } = useAuth();
  return (
    <div>
      <span data-testid="role">{loading ? "loading" : String(role)}</span>
      <button onClick={refreshRole}>retry</button>
    </div>
  );
}
const renderAuth = () => render(<AuthProvider><Probe /></AuthProvider>);
const role = () => screen.getByTestId("role").textContent;

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
  auth.session = { user: { id: "u1", email: "v@example.com" } };
});
afterEach(cleanup);

test("the role is read from the server and remembered on this phone", async () => {
  supabaseAuth.getCurrentRoleFromProfile.mockResolvedValue("vendor");
  renderAuth();
  await waitFor(() => expect(role()).toBe("vendor"));
  expect(window.localStorage.getItem("gtc:role:u1")).toBe("vendor");
});

test("no signal when the app wakes up: the remembered role opens the app instead of a blank page", async () => {
  window.localStorage.setItem("gtc:role:u1", "vendor");
  supabaseAuth.getCurrentRoleFromProfile.mockRejectedValue(new Error("Failed to fetch"));
  renderAuth();
  await waitFor(() => expect(role()).toBe("vendor"));
});

test("a role that cannot be read stays unknown, then recovers by itself when the internet returns", async () => {
  supabaseAuth.getCurrentRoleFromProfile.mockRejectedValueOnce(new Error("Failed to fetch")).mockResolvedValue("vendor");
  renderAuth();
  await waitFor(() => expect(role()).toBe("null"));
  await act(async () => {
    window.dispatchEvent(new Event("online"));
  });
  await waitFor(() => expect(role()).toBe("vendor"));
});

test("it also retries when the app comes back to the front", async () => {
  supabaseAuth.getCurrentRoleFromProfile.mockResolvedValueOnce(null).mockResolvedValue("manager");
  renderAuth();
  await waitFor(() => expect(role()).toBe("null"));
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await waitFor(() => expect(role()).toBe("manager"));
});

test("a damaged remembered value is ignored", async () => {
  window.localStorage.setItem("gtc:role:u1", "superuser");
  supabaseAuth.getCurrentRoleFromProfile.mockRejectedValue(new Error("offline"));
  renderAuth();
  await waitFor(() => expect(role()).toBe("null"));
});

test("the Try again button reads the role", async () => {
  supabaseAuth.getCurrentRoleFromProfile.mockResolvedValueOnce(null).mockResolvedValue("vendor");
  renderAuth();
  await waitFor(() => expect(role()).toBe("null"));
  fireEvent.click(screen.getByRole("button", { name: "retry" }));
  await waitFor(() => expect(role()).toBe("vendor"));
});

test("signed out: no role and nothing remembered is used", async () => {
  auth.session = null;
  window.localStorage.setItem("gtc:role:u1", "vendor");
  renderAuth();
  await waitFor(() => expect(role()).toBe("null"));
  expect(supabaseAuth.getCurrentRoleFromProfile).not.toHaveBeenCalled();
});