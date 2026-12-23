/* eslint-disable no-unused-vars */

import React, { useEffect, useState } from "react";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { toast } from "sonner";
import { Plus, Trash2, Save, X, IndianRupee } from "lucide-react";
import { createExpense } from "../../api/expenses";
import {
  addKabadiwalaPurchase,
  listKabadiwalaBalances,
  listKabadiwalaPurchases,
  recordKabadiwalaPayment,
} from "../../api/kabadiwala";
import { listGlobalRates, listVendorsWithRates } from "../../api/rates";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { usePageRefresh } from "../../utils/pageRefreshContext";

export function KabadiwalaManager() {
  const [activeForm, setActiveForm] = useState("purchase");
  const { setRefreshHandler } = usePageRefresh();
  const vendorsResource = useApiResource(listVendorsWithRates);
  const materialsResource = useApiResource(listGlobalRates);
  const recordsResource = useApiResource(listKabadiwalaPurchases);
  const balanceResource = useApiResource(
    async (vendor_id, date) => {
      const result = await listKabadiwalaBalances({ date });
      const row = (result.balances || []).find(
        (balance) => balance.vendor_id === vendor_id
      );
      return row || {
        previous_balance: 0,
        today_purchase: 0,
        today_paid: 0,
        balance: 0,
      };
    },
    { immediate: false }
  );
  const vendors = (vendorsResource.data?.vendors || []).filter(
    (vendor) => vendor.type === "kabadiwala"
  );
  const scrapTypes = materialsResource.data?.materials || [];
  const records = recordsResource.data?.kabadiwala || [];
  const balanceInfo = {
    previous_balance: balanceResource.data?.previous_balance || 0,
    today_purchase: balanceResource.data?.today_purchase || 0,
    today_paid: balanceResource.data?.today_paid || 0,
    current_balance: balanceResource.data?.balance || 0,
  };

  const [payForm, setPayForm] = useState({
    vendor_id: "",
    amount: "",
    mode: "cash",
    note: "",
    date: new Date().toISOString().split("T")[0],
  });

  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    vendor_id: "",
    vehicle_number: "",
    scraps: [{ scrap_type_id: "", weight: "", rate: 0, amount: 0, isNew: false, material: "" }],
  });

  const fetchBalanceForVendor = balanceResource.refetch;

  useEffect(() => {
    setRefreshHandler(() => {
      vendorsResource.refetch();
      materialsResource.refetch();
      recordsResource.refetch();
      if (form.vendor_id) fetchBalanceForVendor(form.vendor_id, form.date);
    });

    return () => setRefreshHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.vendor_id, form.date]);

  // Vendor Change
  const onVendorChange = (vendor_id) => {
    setForm(prev => ({ ...prev, vendor_id }));

    // also update payment vendor
    setPayForm(prev => ({ ...prev, vendor_id }));

    const vendor = vendors.find(v => v.vendor_id === vendor_id);
    if (!vendor) return;

    setForm(prev => ({
      ...prev,
      scraps: prev.scraps.map(row => {
        if (!row.scrap_type_id) return row;
        const r = vendor.rates.find(rr => rr.scrap_type_id === row.scrap_type_id);
        const rate = r ? Number(r.vendor_rate) : 0;
        const amount = Number(row.weight || 0) * rate;
        return { ...row, rate, amount };
      })
    }));

    // new: update balances
    fetchBalanceForVendor(vendor_id, form.date);
  };

  const addScrapRow = () => {
    setForm(prev => ({
      ...prev,
      scraps: [...prev.scraps, { scrap_type_id: "", weight: "", rate: 0, amount: 0, isNew: false, material: "" }]
    }));
  };

  const removeScrapRow = (idx) => {
    setForm(prev => ({
      ...prev,
      scraps: prev.scraps.filter((_, i) => i !== idx)
    }));
  };

  const onScrapChange = (idx, key, val) => {
    setForm(prev => {
      const rows = [...prev.scraps];
      // update key
      if (key === "scrap_type_id") {
        // selecting an existing scrap type or switching to 'new'
        if (val === "__new__") {
          rows[idx] = { ...rows[idx], scrap_type_id: "", isNew: true, material: "", rate: "" };
        } else {
          rows[idx] = { ...rows[idx], scrap_type_id: val, isNew: false, material: "" };
        }
      } else {
        rows[idx] = { ...rows[idx], [key]: val };
      }

      const vendor = vendors.find(v => v.vendor_id === prev.vendor_id);

      // Only auto-fill rate when material selection changes.
      // If user edits rate manually, don't overwrite it.
      if (key === "scrap_type_id" && !rows[idx].isNew && rows[idx].scrap_type_id && vendor) {
        const rateEntry = vendor.rates.find(r => r.scrap_type_id === rows[idx].scrap_type_id);
        rows[idx].rate = rateEntry ? Number(rateEntry.vendor_rate) : rows[idx].rate || 0;
      }

      // recalc amount
      const w = Number(rows[idx].weight || 0);
      const r = Number(rows[idx].rate || 0);
      rows[idx].amount = Number((w * r).toFixed(2));

      return { ...prev, scraps: rows };
    });
  };

  const totalAmountForm = form.scraps.reduce(
    (s, it) => s + Number(it.amount || 0),
    0
  );

  const { mutate: savePurchase, loading: purchaseLoading } = useApiMutation(
    addKabadiwalaPurchase,
    {
      successMessage: "Saved",
      refreshOnSuccess: false,
    }
  );
  const { mutate: savePayment, loading: paymentLoading } = useApiMutation(
    async (payload) => {
      const result = await recordKabadiwalaPayment(payload);
      const vendor = vendors.find((item) => item.vendor_id === payload.vendor_id);
      try {
        await createExpense({
          date: payload.date,
          category: "Kabadiwala",
          description: payload.note || "",
          amount: payload.amount,
          payment_mode: payload.mode === "bank" ? "Bank" : "Cash",
          paid_to: vendor?.vendor_name || "",
          labour_id: null,
          vendor_id: payload.vendor_id,
          vendor_type: "kabadiwala",
        });
      } catch (_error) {
        toast.error("Payment saved, but expense entry failed");
      }
      return result;
    },
    {
      successMessage: "Payment recorded",
      refreshOnSuccess: false,
    }
  );
  const isSubmitting = purchaseLoading || paymentLoading;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!form.vendor_id) {
      toast.error("Select kabadiwala vendor");
      return;
    }
    if (
      form.scraps.some((scrap) =>
        !scrap.weight ||
        (!scrap.isNew && !scrap.scrap_type_id) ||
        (scrap.isNew && (!String(scrap.material || "").trim() || String(scrap.rate || "").trim() === ""))
      )
    ) {
      toast.error("Fill all scrap rows");
      return;
    }

    try {
      await savePurchase({
        vendor_id: form.vendor_id,
        scraps: form.scraps.map((scrap) => ({
          scrap_type_id: scrap.scrap_type_id || undefined,
          material: scrap.isNew ? scrap.material : undefined,
          weight: Number(scrap.weight),
          rate: scrap.rate !== undefined && scrap.rate !== null && scrap.rate !== ""
            ? Number(scrap.rate)
            : undefined,
        })),
        date: form.date,
      });
      setForm({
        date: new Date().toISOString().split("T")[0],
        vendor_id: "",
        vehicle_number: "",
        scraps: [{ scrap_type_id: "", weight: "", rate: 0, amount: 0, isNew: false, material: "" }],
      });
      await recordsResource.refetch();
      await fetchBalanceForVendor(form.vendor_id, form.date);
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!payForm.vendor_id || !payForm.amount) {
      toast.error("Vendor & amount required");
      return;
    }

    try {
      await savePayment({
        vendor_id: payForm.vendor_id,
        amount: Number(payForm.amount),
        mode: payForm.mode,
        note: payForm.note,
        date: payForm.date,
      });
      setPayForm({
        vendor_id: "",
        amount: "",
        mode: "cash",
        note: "",
        date: new Date().toISOString().split("T")[0],
      });
      setActiveForm("purchase");
      await recordsResource.refetch();
      await fetchBalanceForVendor(payForm.vendor_id, payForm.date);
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  return (
    <div className="space-y-6">

      {/* BALANCE CARD 
      <Card>
        <CardHeader>
          <CardTitle>Kabadiwala Daily Balance</CardTitle>
          <CardDescription>
            Same logic as feriwala → previous + purchase - paid = current
          </CardDescription>
        </CardHeader>

        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <Label>Select Vendor</Label>
            <select
              className="border p-2 rounded w-full"
              value={form.vendor_id}
              onChange={(e) => onVendorChange(e.target.value)}
            >
              <option value="">--select--</option>
              {vendors.map(v => (
                <option key={v.vendor_id} value={v.vendor_id}>
                  {v.vendor_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label>Date</Label>
            <Input
              type="date"
              value={form.date}
              onChange={(e) => {
                setForm(prev => ({ ...prev, date: e.target.value }));
                if (form.vendor_id) {
                  fetchBalanceForVendor(form.vendor_id, e.target.value);
                }
              }}
            />
          </div>

          <div>
            <Label>Previous Balance</Label>
            <div className="font-semibold p-2">
              ₹{Number(balanceInfo.previous_balance).toLocaleString()}
            </div>
          </div>

          <div>
            <Label>Current Balance</Label>
            <div className={`font-semibold p-2 ${balanceInfo.current_balance >= 0 ? "text-green-600" : "text-red-600"}`}>
              ₹{Number(balanceInfo.current_balance).toLocaleString()}
            </div>
          </div>
        </CardContent>
      </Card>
*/}
   {vendorsResource.loading || materialsResource.loading || recordsResource.loading ? (
     <LoadingState label="Loading kabadiwala details" />
   ) : vendorsResource.error || materialsResource.error || recordsResource.error ? (
     <ErrorState
       error={vendorsResource.error || materialsResource.error || recordsResource.error}
       onRetry={() => Promise.all([
         vendorsResource.refetch(),
         materialsResource.refetch(),
         recordsResource.refetch(),
       ])}
       retrying={vendorsResource.loading || materialsResource.loading || recordsResource.loading}
     />
   ) : vendors.length === 0 ? (
     <EmptyState
       title="No kabadiwala vendors available"
       message="Add a kabadiwala vendor before recording purchases or withdrawals."
     />
   ) : activeForm === "purchase" ? (
<Card>
  <CardHeader className="px-4 sm:px-6">
    <div className="flex justify-between items-center">
      <CardTitle className="text-lg">Add Purchase</CardTitle>
      <Button size="sm" variant="outline" onClick={() => setActiveForm("withdrawal")}>
        <IndianRupee className="h-4 w-4 sm:mr-2" />
        <span className="hidden sm:inline">Record Withdrawal</span>
      </Button>
    </div>
  </CardHeader>

  <CardContent className="px-4 sm:px-6">
      <form className="space-y-4" onSubmit={handleSubmit}>

        {/* SELECT KABADIWALA */}
        <div>
          <Label>Select Kabadiwala</Label>
          <select
            className="border p-2 rounded w-full"
            value={form.vendor_id}
            required
            onChange={(e) => onVendorChange(e.target.value)}
          >
            <option value="">-- Select Vendor --</option>
            {vendors.map((v) => (
              <option key={v.vendor_id} value={v.vendor_id}>
                {v.vendor_name}
              </option>
            ))}
          </select>
        </div>

        {/* DATE */}
        <div>
          <Label>Date</Label>
          <Input
            type="date"
            value={form.date}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, date: e.target.value }))
            }
            required
          />
        </div>

        {/* SCRAP ROWS */}
        <Label>Scrap Items</Label>

        {form.scraps.map((row, i) => (
          <div key={i} className="manager-scrap-row grid gap-2 sm:gap-3 items-center p-2 bg-gray-50 rounded-lg sm:bg-transparent sm:p-0">

            {/* Material */}
            <div className="space-y-1">
              <select
                className="border p-2 rounded w-full"
                value={row.isNew ? "__new__" : row.scrap_type_id}
                required
                onChange={(e) => onScrapChange(i, "scrap_type_id", e.target.value)}
              >
                <option value="">Material</option>
                {scrapTypes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.material_type}
                  </option>
                ))}
                <option value="__new__">+ Add new item</option>
              </select>

              {row.isNew && (
                <Input
                  type="text"
                  placeholder="New item name"
                  value={row.material}
                  onChange={(e) => onScrapChange(i, "material", e.target.value)}
                />
              )}
            </div>

            {/* Weight */}
            <Input
              type="number"
              placeholder="Weight"
              value={row.weight}
              onChange={(e) => onScrapChange(i, "weight", e.target.value)}
            />

            {/* Rate (editable) */}
            <Input type="number" placeholder="Rate" value={row.rate} onChange={(e) => onScrapChange(i, "rate", e.target.value)} />

            {/* Amount */}
            <Input type="number" value={row.amount} readOnly />

            {/* Remove Row */}
            {form.scraps.length > 1 && (
              <Button type="button" variant="outline" onClick={() => removeScrapRow(i)}>
                <Trash2 />
              </Button>
            )}
          </div>
        ))}

        {/* Add Row Button */}
        <Button type="button" variant="outline" onClick={addScrapRow}>
          <Plus className="mr-2" /> Add More
        </Button>

        {/* Save / Cancel */}
        <div className="flex gap-3 mt-4">
          <Button type="submit" disabled={isSubmitting}>
              <Save className="mr-2" /> {isSubmitting ? 'Saving...' : 'Save Purchase'}
            </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setForm({
                date: new Date().toISOString().split("T")[0],
                vendor_id: "",
                vehicle_number: "",
                scraps: [{ scrap_type_id: "", weight: "", rate: 0, amount: 0, isNew: false, material: "" }],
              });
            }}
          >
            <X className="mr-2" /> Cancel
          </Button>
        </div>
      </form>
  </CardContent>
</Card>
   ) : (
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Record Withdrawal</CardTitle>
              <CardDescription>Money paid to Kabadiwala</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => setActiveForm("purchase")}>
              <X className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Back</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={submitPayment} className="grid grid-cols-1 md:grid-cols-5 gap-3">

            <div>
              <Label></Label>
              <select
                className="border p-2 rounded w-full"
                value={payForm.vendor_id}
                onChange={(e) => setPayForm(prev => ({ ...prev, vendor_id: e.target.value }))}
              >
                <option value="">-- Select Kabadiwala--</option>
                {vendors.map(v => (
                  <option key={v.vendor_id} value={v.vendor_id}>{v.vendor_name}</option>
                ))}
              </select>
            </div>

            <div>
              <Label></Label>
              <Input
                type="date"
                value={payForm.date}
                onChange={(e) => setPayForm(prev => ({ ...prev, date: e.target.value }))}
              />
            </div>

            <div>
              <Label></Label>
              <Input
                type="number"
                 placeholder="Amount"
                value={payForm.amount}
                onChange={(e) => setPayForm(prev => ({ ...prev, amount: e.target.value }))}
              />
            </div>

            <div>
              <Label></Label>
              <select
                className="border p-2 rounded w-full"
                value={payForm.mode}
                onChange={(e) => setPayForm(prev => ({ ...prev, mode: e.target.value }))}
              >
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
              </select>
            </div>

          
            <div>
              <Label></Label>
              <Input
               placeholder="Note"
                value={payForm.note}

                onChange={(e) => setPayForm(prev => ({ ...prev, note: e.target.value }))}
              />
            </div>

            <div className="manager-form-actions md:col-span-5 mt-3">
              <Button type="submit" disabled={isSubmitting}>
                <IndianRupee className="mr-2" /> {isSubmitting ? 'Saving...' : 'Record Withdrawal'}
              </Button>
              <Button type="button" variant="outline" onClick={() => {
                setPayForm({
                  vendor_id: "",
                  amount: "",
                  mode: "cash",
                  note: "",
                  date: new Date().toISOString().split("T")[0],
                });
                setActiveForm("purchase");
              }}>
                <X className="mr-2" /> Back
              </Button>
            </div>

          </form>
        </CardContent>
      </Card>

   )}

      {/* (Existing summary + form + table remain unchanged below) */}
      {/* -- YOUR EXISTING PURCHASE FORM CODE GOES HERE (not repeated) -- */}
      
    </div>
  );
}

export default KabadiwalaManager;
