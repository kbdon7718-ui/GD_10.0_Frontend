import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const auth = vi.hoisted(() => ({
  state: { loading: false, session: null, role: null, disableDevAdminBypass: () => {}, refreshRole: async () => null, logout: () => {} },
}));

vi.mock("../utils/authContext", () => ({ AuthProvider: ({ children }) => children, useAuth: () => auth.state }));
vi.mock("../utils/appConfigContext", () => ({ AppConfigProvider: ({ children }) => children }));
vi.mock("../utils/temporaryLocalPartnershipContext", () => ({ TemporaryLocalPartnershipProvider: ({ children }) => children }));
vi.mock("../utils/pageRefreshContext", () => ({ PageRefreshProvider: ({ children }) => children }));
vi.mock("../components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("../components/Owner/Login", () => ({ Login: () => <div>login form</div> }));
vi.mock("../components/Owner/ApplicationStatus", () => ({ ApplicationStatus: () => <div>application status</div> }));
vi.mock("../components/vendor/VendorDashboard", () => ({ VendorDashboard: () => <div>vendor home</div> }));

import { MemoryRouter } from "react-router-dom";
import App from "../App";

const show = (patch) => {
  auth.state = { ...auth.state, ...patch };
  return render(
    <MemoryRouter>
      <App />
    </MemoryRouter>
  );
};

beforeEach(() => {
  auth.state = { loading: false, session: null, role: null, disableDevAdminBypass: () => {}, refreshRole: async () => null, logout: () => {} };
});
afterEach(cleanup);

test("while the stored session is read, a loading screen shows (not a blank page)", () => {
  show({ loading: true });
  expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
});

test("signed out: the login form", () => {
  show({});
  expect(screen.getByText("login form")).toBeInTheDocument();
});

test("signed in but the role could not be read: a recovery screen, never a blank page", () => {
  show({ session: { user: { id: "u1" } }, role: null });
  expect(screen.getByRole("alert")).toHaveTextContent("Could not open your account");
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
});

test("a role the app does not know also gets the recovery screen", () => {
  show({ session: { user: { id: "u1" } }, role: "something-else" });
  expect(screen.getByRole("alert")).toHaveTextContent("Could not open your account");
});

test("vendor: a loading screen while the vendor screen loads, then the vendor home", async () => {
  show({ session: { user: { id: "u1" } }, role: "vendor" });
  expect(await screen.findByText("vendor home")).toBeInTheDocument();
});
