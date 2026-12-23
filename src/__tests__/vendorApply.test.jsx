import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const applyAsVendor = vi.hoisted(() => vi.fn(async () => ({ status: "pending" })));
vi.mock("../api/partner", () => ({ applyAsVendor, getMyApplication: vi.fn(async () => null) }));
vi.mock("../utils/authContext", () => ({ useAuth: () => ({ login: vi.fn(), logout: vi.fn() }) }));

import { Login } from "../components/Owner/Login";
import { ThemeProvider } from "../utils/themeContext";

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    media: "",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  applyAsVendor.mockClear();
});
afterEach(cleanup);

const renderLogin = () => render(<ThemeProvider><Login /></ThemeProvider>);

test("new vendor can apply from the sign-in page and sees the waiting message", async () => {
  renderLogin();
  fireEvent.click(screen.getByRole("button", { name: /Create a vendor account/ }));
  expect(screen.getByRole("heading", { name: /Become a ScrapCo vendor/ })).toBeInTheDocument();

  // Required fields are checked before anything is sent.
  fireEvent.click(screen.getByRole("button", { name: /Submit application/ }));
  expect(await screen.findByText("Enter your full name.")).toBeInTheDocument();
  expect(applyAsVendor).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ravi Kumar" } });
  fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "+91 98765 43210" } });
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "Ravi@Example.com" } });
  fireEvent.change(screen.getByLabelText("Create a password"), { target: { value: "strongpass1" } });
  fireEvent.click(screen.getByRole("button", { name: /Door-to-door collector/ }));
  fireEvent.click(screen.getByRole("button", { name: "Narnaul" }));
  fireEvent.click(screen.getByRole("button", { name: /Submit application/ }));

  await waitFor(() =>
    expect(applyAsVendor).toHaveBeenCalledWith({
      full_name: "Ravi Kumar",
      business_name: undefined,
      phone: "9876543210",
      email: "ravi@example.com",
      password: "strongpass1",
      vendor_type: "feriwala",
      city: "Narnaul",
      area: undefined,
    })
  );
  expect(await screen.findByRole("heading", { name: /Thanks for applying/ })).toBeInTheDocument();
  expect(screen.getByText("ravi@example.com")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /Back to sign in/ }));
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});

test("the admin sign-in page does not offer vendor sign-up", () => {
  render(<ThemeProvider><Login expectedRole="admin" /></ThemeProvider>);
  expect(screen.queryByRole("button", { name: /Create a vendor account/ })).toBeNull();
});
