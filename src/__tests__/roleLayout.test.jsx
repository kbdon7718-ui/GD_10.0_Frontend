import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { RoleLayout, RoleTableScroll } from "../components/RoleLayout";
import { ThemeProvider } from "../utils/themeContext";

const items = [
  { value: "dashboard", label: "Dashboard", icon: <span>D</span> },
  { value: "labour", label: "Labour", icon: <span>L</span> },
];

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    media: "(prefers-color-scheme: dark)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});

afterEach(cleanup);

const renderLayout = (props) => render(
  <ThemeProvider>
    <RoleLayout {...props}>
      <RoleTableScroll><table aria-label="Records"><tbody /></table></RoleTableScroll>
    </RoleLayout>
  </ThemeProvider>
);

test("renders accessible section navigation and reports the active section", () => {
  const onNavigate = vi.fn();
  renderLayout({ role: "owner", navItems: items, activeNav: "dashboard", onNavigate });

  const navigation = screen.getByRole("navigation", { name: "Owner sections" });
  expect(navigation).toHaveClass("role-layout__navigation--section");
  expect(screen.getByRole("button", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(screen.getByRole("button", { name: "Labour" }));
  expect(onNavigate).toHaveBeenCalledWith("labour");
  expect(screen.getByRole("table", { name: "Records" }).parentElement).toHaveClass("role-layout__table-scroll");
});

test("uses fixed bottom navigation and safe content spacing for vendors", () => {
  renderLayout({ role: "vendor", navItems: items, activeNav: "labour", onNavigate: vi.fn() });

  expect(screen.getByRole("navigation", { name: "Vendor sections" })).toHaveClass("role-layout__navigation--bottom");
  expect(screen.getByRole("main")).toHaveClass("role-layout__content--bottom-nav");
  expect(screen.getByRole("button", { name: "Labour" })).toHaveAttribute("aria-current", "page");
});