import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const auth = vi.hoisted(() => ({ state: { role: null, session: null } }));
vi.mock("../utils/authContext", () => ({ useAuth: () => auth.state }));

import { BrandBridge } from "../brand/BrandContext";
import { BRANDS, brandFor } from "../brand/brands";
import { BrandMark } from "../components/BrandMark";

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.brand;
  document.head.querySelectorAll('meta[name="theme-color"], meta[name="description"]').forEach((m) => m.remove());
});

describe("brandFor", () => {
  test("only the godown owner and manager see GTC; everyone else sees ScrapCo", () => {
    expect(brandFor("owner")).toBe(BRANDS.gtc);
    expect(brandFor("manager")).toBe(BRANDS.gtc);
    for (const role of ["vendor", "applicant", "admin", null, undefined, "something-else"]) {
      expect(brandFor(role)).toBe(BRANDS.scrapco);
    }
  });

  test("each brand has a logo, a name and a theme colour", () => {
    for (const brand of Object.values(BRANDS)) {
      expect(brand.name).toBeTruthy();
      expect(brand.logo).toMatch(/^\/brand\//);
      expect(brand.themeColor).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe("BrandBridge", () => {
  const show = (state) => {
    auth.state = state;
    return render(
      <BrandBridge>
        <BrandMark />
      </BrandBridge>
    );
  };

  test("a vendor sees the ScrapCo logo and name, and the page takes the ScrapCo theme", () => {
    show({ role: "vendor", session: { user: { id: "u1" } } });
    expect(screen.getByText("ScrapCo")).toBeInTheDocument();
    expect(document.querySelector("img.gt-brand__logo")).toHaveAttribute("src", "/brand/scrapco-mark.png");
    expect(document.documentElement.dataset.brand).toBe("scrapco");
    expect(document.title).toBe("ScrapCo Partner");
    expect(document.head.querySelector('meta[name="theme-color"]')).toHaveAttribute("content", "#15803d");
  });

  test("a godown owner sees GTC", () => {
    show({ role: "owner", session: { user: { id: "u1" } } });
    expect(screen.getByText("GTC")).toBeInTheDocument();
    expect(document.querySelector("img.gt-brand__logo")).toHaveAttribute("src", "/brand/gtc-mark.webp");
    expect(document.documentElement.dataset.brand).toBe("gtc");
    expect(document.title).toMatch(/^GTC/);
  });

  test("signed out (the sign-in page) is ScrapCo even if a role is left over", () => {
    show({ role: "owner", session: null });
    expect(screen.getByText("ScrapCo")).toBeInTheDocument();
    expect(document.documentElement.dataset.brand).toBe("scrapco");
  });
});

describe("BrandMark", () => {
  test("outside any provider (error and loading screens) it falls back to ScrapCo", () => {
    render(<BrandMark />);
    expect(screen.getByText("ScrapCo")).toBeInTheDocument();
  });

  test("without the name it is still announced as the brand", () => {
    render(<BrandMark showText={false} />);
    expect(screen.getByRole("img", { name: "ScrapCo" })).toBeInTheDocument();
  });
});
