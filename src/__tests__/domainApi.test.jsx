import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiClient = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn(), request: vi.fn(),
  buildUrl: vi.fn((base, path) => `${String(base).replace(/\/$/, "")}/${String(path).replace(/^\//, "")}`),
}));
vi.mock("../utils/apiClient", () => ({ default: apiClient, buildUrl: apiClient.buildUrl }));

import { getAppScope, setAppScope } from "../config/appConfig";
import { AppConfigProvider, useAppConfig } from "../utils/appConfigContext";
import { createExpense, listExpenses } from "../api/expenses";
import { listFeriwalaPurchases } from "../api/feriwala";
import { listKabadiwalaPurchases } from "../api/kabadiwala";
import { listLabour } from "../api/labour";
import { listTrucks } from "../api/truck";
import { listRokadiAccounts } from "../api/rokadi";
import { listMaalIn } from "../api/maalIn";
import { listMaalOutSales, openMaalOutInvoice, renderMaalOutInvoice } from "../api/maalOut";
import { getAdminDashboardData, getAdminRequestOptions, updateAdminUser } from "../api/admin";
import { getVendorDashboardData } from "../api/vendor";
import { listNearbyPickups } from "../api/pickup";
import { createPartySale, listPartySales } from "../api/party";
import { listBankAccounts } from "../api/bank";
import { listGlobalRates } from "../api/rates";
import { forwardOffer } from "../api/offer";
import { getDashboardOverview } from "../api/dashboard";
import { generateAi, runAiCommand } from "../api/ai";
import { geminiChat } from "../utils/ai/geminiClient";

const company_id = "2f762c5e-5274-4a65-aa66-15a7642a1608";
const godown_id = "fbf61954-4d32-4cb4-92ea-d0fe3be01311";
const scoped = `company_id=${company_id}&godown_id=${godown_id}`;

beforeEach(() => {
  vi.clearAllMocks();
  setAppScope({ company_id, godown_id });
  const response = { success: true, data: { ok: true } };
  apiClient.get.mockResolvedValue(response);
  apiClient.post.mockResolvedValue(response);
  apiClient.put.mockResolvedValue(response);
  apiClient.del.mockResolvedValue(response);
  apiClient.request.mockResolvedValue(response);
});

describe("domain API wrappers", () => {
  it("injects configured scope, permits explicit overrides, and unwraps data", async () => {
    apiClient.get.mockResolvedValueOnce({ success: true, data: { expenses: [{ id: 1 }] } });
    await expect(listExpenses({ date: "2025-01-02", godown_id: "override" }))
      .resolves.toEqual({ expenses: [{ id: 1 }] });
    expect(apiClient.get).toHaveBeenCalledWith(
      `/api/expenses/list?company_id=${company_id}&godown_id=override&date=2025-01-02`,
      undefined
    );
  });

  it("matches the mounted read paths for every scoped backend domain", async () => {
    const cases = [
      [listFeriwalaPurchases, `/api/feriwala/list?${scoped}`],
      [listKabadiwalaPurchases, `/api/kabadiwala/list?${scoped}`],
      [listLabour, `/api/labour/all?${scoped}`],
      [listTrucks, `/api/truck/all?${scoped}`],
      [listRokadiAccounts, `/api/rokadi/accounts?${scoped}`],
      [listMaalIn, `/api/maalin/list?${scoped}`],
      [listMaalOutSales, `/api/maalout/list-sales?${scoped}`],
      [listBankAccounts, `/api/bank/accounts?${scoped}`],
      [getDashboardOverview, `/api/dashboard/overview?${scoped}`],
    ];

    for (const [call, path] of cases) {
      await expect(call()).resolves.toEqual({ ok: true });
      expect(apiClient.get).toHaveBeenLastCalledWith(path, undefined);
    }

    await listGlobalRates();
    expect(apiClient.get).toHaveBeenLastCalledWith("/api/rates/global", undefined);
  });

  it("uses the real mutation and AI paths through apiClient", async () => {
    await createExpense({ amount: 10 });
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/api/expenses", { company_id, godown_id, amount: 10 }, undefined
    );

    await forwardOffer({ request_id: "r1" });
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/api/offer", { request_id: "r1" }, undefined
    );

    await generateAi({ messages: [] });
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/api/ai/generate", { messages: [] }, undefined
    );

    await runAiCommand("show balance");
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/ai-command", { commandText: "show balance" }, undefined
    );
  });

  it("routes Gemini chat through the authenticated AI wrapper", async () => {
    apiClient.post.mockResolvedValueOnce({ success: true, data: { text: "Namaste" } });
    await expect(geminiChat({
      systemPrompt: "Help",
      messages: [{ role: "user", text: "Hello" }],
    })).resolves.toBe("Namaste");
    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/ai/generate",
      {
        systemPrompt: "Help",
        messages: [{ role: "user", text: "Hello" }],
        image: null,
      },
      { signal: undefined }
    );
  });

  it("normalizes admin, vendor, pickup, and party wrapper responses", async () => {
    const options = getAdminRequestOptions(true);
    expect(options).toEqual({ auth: false, headers: { "x-dev-admin": "1" } });
    apiClient.get
      .mockResolvedValueOnce({ success: true, profiles: [{ id: "p1" }] })
      .mockResolvedValueOnce({ success: true, vendors: [{ id: "v1" }] })
      .mockResolvedValueOnce({ success: true, audit: [{ id: "a1" }] });
    await expect(getAdminDashboardData(options)).resolves.toEqual({
      profiles: [{ id: "p1" }], vendors: [{ id: "v1" }], audit: [{ id: "a1" }],
    });
    expect(apiClient.get).toHaveBeenCalledWith("/api/admin/profiles?limit=300", options);

    apiClient.get
      .mockResolvedValueOnce({ success: true, vendor: { id: "v1" }, profile: { vendor_id: "v1" } })
      .mockResolvedValueOnce({ success: true, ledger: [{ id: "l1" }], outstanding: "12.5" })
      .mockResolvedValueOnce({ success: true, rates: [{ scrap_type_id: "s1" }] });
    await expect(getVendorDashboardData()).resolves.toMatchObject({
      vendor: { id: "v1" }, ledger: [{ id: "l1" }], outstanding: 12.5,
    });

    apiClient.get.mockResolvedValueOnce({ success: true, pickups: [{ id: "x1" }], offline: true });
    await expect(listNearbyPickups("v1", 15)).resolves.toEqual({ pickups: [{ id: "x1" }], offline: true });
    expect(apiClient.get).toHaveBeenLastCalledWith("/api/pickup/nearby?vendor_id=v1&radius_km=15", undefined);

    apiClient.get.mockResolvedValueOnce({ success: true, data: [{ id: "sale1" }] });
    await expect(listPartySales("company-1")).resolves.toEqual([{ id: "sale1" }]);
    await createPartySale({ amount: 20 });
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/api/party/add", { company_id, godown_id, amount: 20 }, undefined
    );
  });

  it("uses PATCH through apiClient for admin edits", async () => {
    apiClient.request.mockResolvedValueOnce({ success: true, data: { id: "user/1" } });
    await expect(updateAdminUser("user/1", { role: "vendor" })).resolves.toEqual({ id: "user/1" });
    expect(apiClient.request).toHaveBeenCalledWith("/api/admin/users/user%2F1", {
      method: "PATCH", body: { role: "vendor" },
    });
  });

  it("builds a safe client-side invoice without a backend request", () => {
    const html = renderMaalOutInvoice({ id: "<invoice>", firm_name: "A & B", original_amount: 10, gst_amount: 2 });
    expect(html).toContain("&lt;invoice&gt;");
    expect(html).toContain("A &amp; B");
    const popup = {
      opener: window, document: { write: vi.fn(), close: vi.fn() },
      focus: vi.fn(), print: vi.fn(),
    };
    vi.spyOn(window, "open").mockReturnValueOnce(popup);
    expect(openMaalOutInvoice({ id: "sale-1", total_invoice_amount: 12 })).toBe(true);
    expect(popup.document.write).toHaveBeenCalledOnce();
    expect(popup.print).toHaveBeenCalledOnce();
    expect(apiClient.get).not.toHaveBeenCalled();
  });
});

function ScopeProbe() {
  const { company_id: companyId, godown_id: godownId, setScope } = useAppConfig();
  return (
    <button onClick={() => setScope({ godown_id: "next-godown" }, { persist: false })}>
      {companyId}:{godownId}
    </button>
  );
}

describe("AppConfigProvider", () => {
  it("provides and updates the shared wrapper scope", () => {
    render(
      <AppConfigProvider initialScope={{ company_id: "context-company", godown_id: "context-godown" }}>
        <ScopeProbe />
      </AppConfigProvider>
    );

    expect(screen.getByRole("button").textContent).toBe("context-company:context-godown");
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button").textContent).toBe("context-company:next-godown");
    expect(getAppScope()).toEqual({ company_id: "context-company", godown_id: "next-godown" });
  });
});