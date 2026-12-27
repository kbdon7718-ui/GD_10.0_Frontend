import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const state = vi.hoisted(() => ({ refreshRole: vi.fn(async () => null), logout: vi.fn() }));
vi.mock("../utils/authContext", () => ({ useAuth: () => state }));
vi.mock("../utils/appResume", async (importOriginal) => ({ ...(await importOriginal()), reloadOnce: vi.fn() }));

import { AccountRecovery } from "../components/AccountRecovery";
import { AppErrorBoundary } from "../components/AppErrorBoundary";
import { reloadOnce } from "../utils/appResume";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function Boom({ message }) {
  throw new Error(message);
}

describe("AppErrorBoundary", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  test("a crash shows a message and a Reload button, not a blank page", () => {
    render(<AppErrorBoundary><Boom message="Cannot read properties of undefined" /></AppErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(reloadOnce).not.toHaveBeenCalled();
  });

  test("a code file that could not be loaded reloads the app by itself", () => {
    render(<AppErrorBoundary><Boom message="Failed to fetch dynamically imported module: /assets/VendorDashboard.js" /></AppErrorBoundary>);
    expect(reloadOnce).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  test("normal screens pass straight through", () => {
    render(<AppErrorBoundary><p>hello vendor</p></AppErrorBoundary>);
    expect(screen.getByText("hello vendor")).toBeInTheDocument();
  });
});

describe("AccountRecovery", () => {
  test("explains the problem and offers Try again and Log out", async () => {
    render(<AccountRecovery />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not open your account");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(state.refreshRole).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(state.logout).toHaveBeenCalled();
  });
});