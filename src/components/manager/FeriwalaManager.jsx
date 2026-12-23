import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { toast } from "sonner";
import { Plus, Trash2, Save, X, IndianRupee } from "lucide-react";
import { createExpense } from "../../api/expenses";
import {
  addFeriwalaPurchase,
  recordFeriwalaWithdrawal,
} from "../../api/feriwala";
import { listGlobalRates, listVendorsWithRates } from "../../api/rates";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { usePageRefresh } from "../../utils/pageRefreshContext";


export function FeriwalaManager() {
  const [activeForm, setActiveForm] = useState("purchase");
  const { setRefreshHandler } = usePageRefresh();
  const vendorsResource = useApiResource(listVendorsWithRates);
  const materialsResource = useApiResource(listGlobalRates);
  const vendors = (vendorsResource.data?.vendors || []).filter(
    (vendor) => vendor.type === "feriwala"
  );
  const scrapTypes = materialsResource.data?.materials || [];

  // PURCHASE FORM
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split("T")[0],
    vendor_id: "",
    scraps: [{ material: "", rate: "", weight: "", amount: "", isNew: false, material_name: "", rateEdited: false }],
  });

  // WITHDRAWAL FORM
  const [withdrawForm, setWithdrawForm] = useState({
    date: new Date().toISOString().split("T")[0],
    vendor_id: "",
    amount: "",
    mode: "cash",
    note: "",
  });

  const account_id = "11a59a0a-bd93-41f3-bb45-ce0470a280c1";

  useEffect(() => {
    setRefreshHandler(() => {
      vendorsResource.refetch();
      materialsResource.refetch();
    });
    return () => setRefreshHandler(null);
    // The page refresh registration intentionally follows the stable refetch callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ================================
    PURCHASE FORM HANDLERS
  ================================ */

  const resetForm = () => {
    setFormData({
      date: new Date().toISOString().split("T")[0],
      vendor_id: "",
      scraps: [{ material: "", rate: "", weight: "", amount: "", isNew: false, material_name: "", rateEdited: false }],
    });
  };

  const onVendorChange = (vendor_id) => {
    const vendor = vendors.find((v) => v.vendor_id === vendor_id);

    setFormData((prev) => {
      const scraps = prev.scraps.map((row) => {
        if (row.isNew) return row;
        if (!row.material) return row;
        if (row.rateEdited) return row;
        if (!vendor) return row;

        const rateEntry = vendor.rates.find((r) => r.scrap_type_id === row.material);
        const rate = rateEntry ? rateEntry.vendor_rate : 0;
        const weight = parseFloat(row.weight || 0);
        const amount = weight * parseFloat(rate || 0);
        return { ...row, rate, amount };
      });

      return { ...prev, vendor_id, scraps };
    });
  };

  const resetWithdrawalForm = () => {
    setWithdrawForm({
      date: new Date().toISOString().split("T")[0],
      vendor_id: "",
      amount: "",
      mode: "cash",
      note: "",
    });
    setActiveForm("purchase");
  };

  const handleScrapChange = (index, key, value) => {
    const updated = [...formData.scraps];
    if (key === "material") {
      // selecting existing material id or 'new'
      if (value === "__new__") {
        updated[index].material = ""; // clear id
        updated[index].isNew = true;
        updated[index].material_name = "";
        updated[index].rate = "";
        updated[index].rateEdited = false;
      } else {
        updated[index].material = value;
        updated[index].isNew = false;
        updated[index].material_name = "";
        // auto-populate vendor rate on material change (user can edit afterwards)
        const vendor = vendors.find((v) => v.vendor_id === formData.vendor_id);
        if (vendor) {
          const rateEntry = vendor.rates.find((r) => r.scrap_type_id === value);
          updated[index].rate = rateEntry ? rateEntry.vendor_rate : 0;
          updated[index].rateEdited = false;
        }
      }
    } else {
      updated[index][key] = value;
      if (key === "rate") {
        updated[index].rateEdited = String(value).trim() !== "";
      }
    }

    if (key === "weight" || key === "rate" || key === "material") {
      const weight = parseFloat(updated[index].weight || 0);
      const rate = parseFloat(updated[index].rate || 0);
      updated[index].amount = weight * rate;
    }

    setFormData({ ...formData, scraps: updated });
  };

  const addScrapRow = () => {
    setFormData({
      ...formData,
      scraps: [...formData.scraps, { material: "", rate: "", weight: "", amount: "", isNew: false, material_name: "", rateEdited: false }],
    });
  };

  const removeScrap = (i) => {
    const updated = formData.scraps.filter((_, idx) => idx !== i);
    setFormData({ ...formData, scraps: updated });
    };
  /* ================================
    SUBMIT PURCHASE
  ================================ */

  const { mutate: savePurchase, loading: purchaseLoading } = useApiMutation(
    addFeriwalaPurchase,
    {
      successMessage: "Feriwala purchase added!",
      refreshOnSuccess: false,
    }
  );
  const { mutate: saveWithdrawal, loading: withdrawalLoading } = useApiMutation(
    async (payload) => {
      const result = await recordFeriwalaWithdrawal(payload);
      const vendor = vendors.find((item) => item.vendor_id === payload.vendor_id);
      try {
        await createExpense({
          date: payload.date,
          category: "Feriwala",
          description: payload.note || "",
          amount: payload.amount,
          payment_mode: payload.mode === "bank" ? "Bank" : "Cash",
          paid_to: vendor?.vendor_name || "",
          labour_id: null,
          vendor_id: payload.vendor_id,
          vendor_type: "feriwala",
        });
      } catch (_error) {
        toast.error("Withdrawal saved, but expense entry failed");
      }
      return result;
    },
    {
      successMessage: "Withdrawal recorded!",
      refreshOnSuccess: false,
    }
  );
  const isSubmitting = purchaseLoading || withdrawalLoading;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.vendor_id) {
      toast.error("Select feriwala");
      return;
    }

    const invalidRow = formData.scraps.some((scrap) => {
      const hasWeight = String(scrap.weight || "").trim() !== "";
      const hasExistingMaterial = !scrap.isNew && String(scrap.material || "").trim() !== "";
      const hasNewMaterialName = scrap.isNew && String(scrap.material_name || "").trim() !== "";
      const hasRateForNew = !scrap.isNew || String(scrap.rate || "").trim() !== "";
      return !hasWeight || (!hasExistingMaterial && !hasNewMaterialName) || !hasRateForNew;
    });

    if (invalidRow) {
      toast.error("Fill all scrap rows");
      return;
    }

    try {
      await savePurchase({
        vendor_id: formData.vendor_id,
        scraps: formData.scraps.map((scrap) => ({
          scrap_type_id: scrap.isNew ? undefined : scrap.material,
          material: scrap.isNew ? scrap.material_name : undefined,
          weight: Number(scrap.weight),
          rate: scrap.rate !== undefined && scrap.rate !== null && scrap.rate !== ""
            ? Number(scrap.rate)
            : undefined,
        })),
        account_id,
      });
      resetForm();
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  /* ================================
    WITHDRAWAL FORM HANDLERS
  ================================ */

  const handleWithdrawChange = (key, value) => {
    setWithdrawForm({ ...withdrawForm, [key]: value });
  };

  const submitWithdrawal = async (e) => {
    e.preventDefault();

    if (!withdrawForm.vendor_id || !withdrawForm.amount) {
      toast.error("Select vendor & enter amount");
      return;
    }

    try {
      await saveWithdrawal({
        vendor_id: withdrawForm.vendor_id,
        amount: Number(withdrawForm.amount),
        date: withdrawForm.date,
        mode: withdrawForm.mode,
        note: withdrawForm.note,
      });
      resetWithdrawalForm();
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  /* ================================
      RETURN UI
  ================================ */

  return (
    <div className="space-y-6">

      {vendorsResource.loading || materialsResource.loading ? (
        <LoadingState label="Loading feriwala details" />
      ) : vendorsResource.error || materialsResource.error ? (
        <ErrorState
          error={vendorsResource.error || materialsResource.error}
          onRetry={() => Promise.all([
            vendorsResource.refetch(),
            materialsResource.refetch(),
          ])}
          retrying={vendorsResource.loading || materialsResource.loading}
        />
      ) : vendors.length === 0 ? (
        <EmptyState
          title="No feriwala vendors available"
          message="Add a feriwala vendor before recording purchases or withdrawals."
        />
      ) : activeForm === "purchase" ? (
        <Card>
          <CardHeader className="px-4 sm:px-6">
            <div className="flex justify-between items-center">
              <CardTitle className="text-lg">Add Purchase</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setActiveForm("withdrawal")}
              >
                <IndianRupee className="h-4 w-4 sm:mr-1" />
                <span className="hidden sm:inline">Record Withdrawal</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="px-4 sm:px-6">
            <form className="space-y-4" onSubmit={handleSubmit}>
              {/* SELECT FERIWALA */}
              <div>
                <Label>Select Feriwala</Label>
                <select
                  className="border p-2 rounded w-full"
                  value={formData.vendor_id}
                  required
                  onChange={(e) =>
                    onVendorChange(e.target.value)
                  }
                >
                  <option value="">-- Select Feriwala --</option>
                  {vendors.map((v) => (
                    <option key={v.vendor_id} value={v.vendor_id}>
                      {v.vendor_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* SCRAPS */}
              <Label>Scrap Items</Label>
              {formData.scraps.map((row, i) => (
                <div key={i} className="manager-scrap-row grid gap-2 items-center">
                  <div className="space-y-1">
                    <select
                      className="border p-2 rounded w-full"
                      value={row.isNew ? "__new__" : row.material}
                      required
                      onChange={(e) =>
                        handleScrapChange(i, "material", e.target.value)
                      }
                    >
                      <option value="">Material</option>
                      <option value="__new__">+ Add new item</option>
                      {scrapTypes.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.material_type}
                        </option>
                      ))}
                    </select>

                    {row.isNew && (
                      <Input
                        type="text"
                        placeholder="New item name"
                        value={row.material_name}
                        onChange={(e) => handleScrapChange(i, "material_name", e.target.value)}
                      />
                    )}
                  </div>

                  <Input
                    type="number"
                    placeholder="Weight"
                    value={row.weight}
                    onChange={(e) =>
                      handleScrapChange(i, "weight", e.target.value)
                    }
                  />

                  <Input
                    type="number"
                    placeholder="Rate"
                    value={row.rate}
                    onChange={(e) =>
                      handleScrapChange(i, "rate", e.target.value)
                    }
                  />

                  <Input type="number" value={row.amount} readOnly />

                  {formData.scraps.length > 1 && (
                    <Button type="button" onClick={() => removeScrap(i)}>
                      <Trash2 />
                    </Button>
                  )}
                </div>
              ))}

              <Button type="button" variant="outline" onClick={addScrapRow}>
                <Plus /> Add More
              </Button>

              <div className="manager-form-actions mt-4">
                <Button type="submit" disabled={isSubmitting}>
                  <Save /> {isSubmitting ? 'Saving...' : 'Save Purchase'}
                </Button>
                <Button variant="outline" type="button" onClick={resetForm}>
                  <X /> Cancel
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
                <CardDescription>Feriwala takes money from godown</CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => setActiveForm("purchase")}>
                <X className="h-4 w-4 sm:mr-1" />
                <span className="hidden sm:inline">Back</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            <form className="space-y-4" onSubmit={submitWithdrawal}>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <select
                  className="border p-2 rounded"
                  value={withdrawForm.vendor_id}
                  required
                  onChange={(e) => handleWithdrawChange("vendor_id", e.target.value)}
                >
                  <option value="">-- Select Feriwala --</option>
                  {vendors.map((v) => (
                    <option key={v.vendor_id} value={v.vendor_id}>
                      {v.vendor_name}
                    </option>
                  ))}
                </select>

                <Input
                  type="date"
                  value={withdrawForm.date}
                  onChange={(e) => handleWithdrawChange("date", e.target.value)}
                />

                <Input
                  type="number"
                  placeholder="Amount"
                  value={withdrawForm.amount}
                  onChange={(e) => handleWithdrawChange("amount", e.target.value)}
                />

                <select
                  className="border p-2 rounded"
                  value={withdrawForm.mode}
                  onChange={(e) => handleWithdrawChange("mode", e.target.value)}
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                </select>

                <Input
                  placeholder="Note (optional)"
                  value={withdrawForm.note}
                  onChange={(e) => handleWithdrawChange("note", e.target.value)}
                />
              </div>

              <div className="flex gap-2 mt-2">
                <Button type="submit" disabled={isSubmitting}>
                  <IndianRupee /> &nbsp; {isSubmitting ? 'Saving...' : 'Record Withdrawal'}
                </Button>
                <Button variant="outline" type="button" onClick={resetWithdrawalForm}>
                  <X /> Back
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

    </div>
  );
}

