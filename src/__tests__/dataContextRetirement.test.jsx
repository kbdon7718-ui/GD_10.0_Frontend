import { act, renderHook } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TemporaryLocalPartnershipProvider,
  useTemporaryLocalPartnership,
} from "../utils/temporaryLocalPartnershipContext";

const sourceRoot = join(process.cwd(), "src");
const sourceExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);

function productionSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__") return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return productionSourceFiles(path);
    return sourceExtensions.has(extname(entry.name)) ? [path] : [];
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("retired mock domain persistence", () => {
  it("contains no legacy mock-domain storage keys, seeded partners, or dataContext consumers", () => {
    const files = productionSourceFiles(sourceRoot);
    const sources = files.map((file) => ({
      file: relative(sourceRoot, file),
      source: readFileSync(file, "utf8"),
    }));
    const legacyKeys = [
      "scrapco_truck_drivers", "scrapco_expenses", "scrapco_maal_in",
      "scrapco_rokadi", "scrapco_feriwala", "scrapco_bank_accounts",
      "scrapco_bank_transactions", "scrapco_workers", "scrapco_attendance",
      "scrapco_kabadiwala", "scrapco_kabadiwala_transactions",
      "scrapco_partners", "scrapco_partner_withdrawals", "scrapco_parties",
      "scrapco_sales_orders", "scrapco_rokadi_accounts",
      "scrapco_material_rates", "scrapco_vendor_custom_rates",
      "scrapco_vendor_offer_", "scrapco_vendor_assigned_",
      "scrapco_vendor_pickup_history_",
    ];

    const violations = sources.flatMap(({ file, source }) => [
      ...legacyKeys.filter((key) => source.includes(key)).map((key) => `${file}: ${key}`),
      ...(source.includes("dataContext") || source.includes("DataProvider")
        ? [`${file}: legacy data context reference`]
        : []),
      ...["Rajesh Kumar", "Amit Sharma"]
        .filter((name) => source.includes(name))
        .map((name) => `${file}: seeded partner ${name}`),
    ]);

    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("keeps partnership CRUD in memory only and resets it with the provider", () => {
    localStorage.setItem("scrapco_partners", JSON.stringify([{ id: "old" }]));
    const storageWrite = vi.spyOn(Storage.prototype, "setItem");
    const wrapper = ({ children }) => (
      <TemporaryLocalPartnershipProvider>{children}</TemporaryLocalPartnershipProvider>
    );
    const first = renderHook(() => useTemporaryLocalPartnership(), { wrapper });

    expect(first.result.current.partners).toEqual([]);
    act(() => first.result.current.addPartner({ name: "Current session" }));
    const partnerId = first.result.current.partners[0].id;
    act(() => first.result.current.addPartnerWithdrawal({
      partnerId,
      amount: 125,
      date: "2026-01-15",
    }));
    expect(first.result.current.partnerWithdrawals).toHaveLength(1);

    act(() => first.result.current.updatePartner(partnerId, { status: "Active" }));
    expect(first.result.current.partners[0].status).toBe("Active");
    act(() => first.result.current.deletePartner(partnerId));
    expect(first.result.current.partners).toEqual([]);
    expect(first.result.current.partnerWithdrawals).toEqual([]);
    expect(storageWrite).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("scrapco_partners"))).toEqual([{ id: "old" }]);

    first.unmount();
    const second = renderHook(() => useTemporaryLocalPartnership(), { wrapper });
    expect(second.result.current.partners).toEqual([]);
    expect(second.result.current.partnerWithdrawals).toEqual([]);
  });
});