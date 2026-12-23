import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import { RoleLayout } from "../components/RoleLayout";
import { ThemeProvider } from "../utils/themeContext";

const navItems = [
  { value: "dashboard", label: "Dashboard", icon: <span>D</span> },
  { value: "labour", label: "Labour", icon: <span>L</span> },
];

function FragileSection({ fail }) {
  if (fail) throw new Error("customer-token-should-not-be-logged");
  return <p>Section is usable</p>;
}

function Subject({ active = "dashboard", fail }) {
  return (
    <ThemeProvider>
      <RoleLayout
        role="owner"
        navItems={navItems}
        activeNav={active}
        onNavigate={() => {}}
        sectionKey={`owner:${active}`}
      >
        <FragileSection fail={fail} />
      </RoleLayout>
    </ThemeProvider>
  );
}

describe("BusinessSectionBoundary", () => {
  let consoleError;

  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({
      matches: false,
      media: "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it("contains a render failure inside the section and retries accessibly", () => {
    const view = render(<Subject fail />);

    expect(screen.getByRole("navigation", { name: "Owner sections" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Dashboard could not be displayed");
    expect(screen.queryByText("customer-token-should-not-be-logged")).not.toBeInTheDocument();

    const diagnostic = consoleError.mock.calls.find(([message]) => message === "Business section render failure");
    expect(diagnostic?.[1]).toMatchObject({ section: "Dashboard", errorType: "Error" });
    expect(JSON.stringify(diagnostic?.[1])).not.toContain("customer-token");

    view.rerender(<Subject fail={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry Dashboard" }));
    expect(screen.getByText("Section is usable")).toBeInTheDocument();
  });
  it("resets the failed section when navigation changes", async () => {
    const view = render(<Subject fail />);
    expect(screen.getByRole("alert")).toBeInTheDocument();

    view.rerender(<Subject active="labour" fail={false} />);

    await waitFor(() => expect(screen.getByText("Section is usable")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Labour" })).toHaveAttribute("aria-current", "page");
  });
});