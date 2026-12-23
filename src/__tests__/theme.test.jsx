import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { AppHeader } from "../components/AppHeader";
import { ThemeToggle } from "../components/ThemeToggle";
import { STORAGE_KEY, ThemeProvider } from "../utils/themeContext";

const setSystemDark = (matches) => {
  window.matchMedia = vi.fn(() => ({
    matches,
    media: "(prefers-color-scheme: dark)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
};

const renderWithTheme = (child = <ThemeToggle />) =>
  render(<ThemeProvider>{child}</ThemeProvider>);

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  setSystemDark(true);
});

afterEach(() => {
  cleanup();
  document.documentElement.className = "";
});

test("uses system dark preference and exposes the toggle in the shared header", async () => {
  renderWithTheme(<AppHeader />);

  await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
  expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();
});

test("persisted preference overrides the system preference", async () => {
  localStorage.setItem(STORAGE_KEY, "light");
  renderWithTheme();

  await waitFor(() => expect(document.documentElement).toHaveClass("light"));
  expect(document.documentElement).not.toHaveClass("dark");
  expect(screen.getByRole("button")).toHaveAccessibleName("Switch to dark mode");
});

test("toggle updates the root class, accessible action, and persisted preference", async () => {
  localStorage.setItem(STORAGE_KEY, "dark");
  renderWithTheme();

  const toggle = await screen.findByRole("button", { name: "Switch to light mode" });
  fireEvent.click(toggle);

  await waitFor(() => expect(document.documentElement).toHaveClass("light"));
  expect(localStorage.getItem(STORAGE_KEY)).toBe("light");
  expect(toggle).toHaveAccessibleName("Switch to dark mode");
});
