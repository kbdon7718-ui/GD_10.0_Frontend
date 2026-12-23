import { deleteData, encodeId, getData, postData, putData, withScope } from "./domain";

export const createMaalOutSale = (payload = {}, options) => postData("/api/maalout/add-sale", withScope(payload), options);
export const updateMaalOutSale = (id, payload, options) => putData(`/api/maalout/update-sale/${encodeId(id)}`, payload, options);
export const deleteMaalOutSale = (id, options) => deleteData(`/api/maalout/delete-sale/${encodeId(id)}`, options);
export const listMaalOutSales = (params = {}, options) => getData("/api/maalout/list-sales", withScope(params), options);
export const createMaalOutPayment = (payload = {}, options) => postData("/api/maalout/add-payment", withScope(payload), options);
export const updateMaalOutPayment = (id, payload, options) => putData(`/api/maalout/update-payment/${encodeId(id)}`, payload, options);
export const deleteMaalOutPayment = (id, options) => deleteData(`/api/maalout/delete-payment/${encodeId(id)}`, options);
export const listMaalOutPayments = (params = {}, options) => getData("/api/maalout/list-payments", withScope(params), options);

const escapeHtml = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const money = (value) => Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function renderMaalOutInvoice(sale = {}) {
  const total = sale.total_invoice_amount ??
    Number(sale.original_amount || 0) + Number(sale.gst_amount || 0);
  const rows = [
    ["Invoice ID", sale.id || "-"], ["Date", String(sale.date || "-").slice(0, 10)],
    ["Firm", sale.firm_name || "-"], ["Bill To", sale.bill_to || "-"],
    ["Ship To", sale.ship_to || "-"], ["Vehicle", sale.vehicle_no || "-"],
    ["Weight", `${sale.weight || 0} kg`], ["Original Rate", `₹${money(sale.original_rate)}`],
    ["Original Amount", `₹${money(sale.original_amount)}`], ["GST", `${sale.gst_percent || 0}%`],
    ["GST Amount", `₹${money(sale.gst_amount)}`], ["Freight", `₹${money(sale.freight)}`],
  ];
  return `<!doctype html><html><head><title>Invoice ${escapeHtml(sale.id || "")}</title><style>body{font-family:system-ui;padding:32px;color:#111}h1{margin-bottom:24px}table{width:100%;border-collapse:collapse}td{padding:9px;border-bottom:1px solid #ddd}td:first-child{font-weight:600;width:40%}.total{font-size:1.2rem;font-weight:700;text-align:right;margin-top:24px}@media print{button{display:none}}</style></head><body><h1>Maal Out Invoice</h1><table>${rows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join("")}</table><div class="total">Total Invoice: ₹${escapeHtml(money(total))}</div><button onclick="window.print()">Print / Save PDF</button></body></html>`;
}

// The backend has no invoice endpoint. Generate the invoice from sale data that
// was already loaded through the authenticated API client instead of issuing an
// unauthenticated browser-navigation request.
export function openMaalOutInvoice(sale) {
  if (typeof window === "undefined" || !sale || typeof sale !== "object") return false;
  const invoiceWindow = window.open("", "_blank");
  if (!invoiceWindow) return false;
  invoiceWindow.opener = null;
  invoiceWindow.document.write(renderMaalOutInvoice(sale));
  invoiceWindow.document.close();
  invoiceWindow.focus();
  invoiceWindow.print();
  return true;
}
