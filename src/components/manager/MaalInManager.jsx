import React, { useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { toast } from "sonner";
import { Plus, Trash2, Save } from "lucide-react";
import { addMaalInItems, createMaalIn } from "../../api/maalIn";
import { listGlobalRates } from "../../api/rates";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";

export default function MaalInManager() {
  const today = new Date().toISOString().split("T")[0];
  const materialsResource = useApiResource(listGlobalRates);
  const scrapTypes = materialsResource.data?.materials || [];

  const [form, setForm] = useState({
    date: today,
    notes: "",
    scraps: [{ scrap_type_id: "", weight: "", rate: 0, amount: 0 }],
  });

  /* =========================
        HANDLERS
  ========================= */

  // Manager Stock In is LOCAL only — rates entered manually.

  const onScrapChange = (idx, key, value) => {
    setForm((prev) => {
      const rows = [...prev.scraps];
      rows[idx] = { ...rows[idx], [key]: value };

      // Manual rate / weight -> amount calculation (Local purchase)
      const w = Number(rows[idx].weight || 0);
      const r = Number(rows[idx].rate || 0);
      rows[idx].amount = Number((w * r).toFixed(2));

      return { ...prev, scraps: rows };
    });
  };

  const addRow = () => {
    setForm((p) => ({
      ...p,
      scraps: [...p.scraps, { scrap_type_id: "", weight: "", rate: 0, amount: 0 }],
    }));
  };

  const removeRow = (i) => {
    setForm((p) => ({
      ...p,
      scraps: p.scraps.filter((_, idx) => idx !== i),
    }));
  };

  const totalAmount = form.scraps.reduce(
    (s, r) => s + Number(r.amount || 0),
    0
  );

  /* =========================
        SUBMIT
  ========================= */

  const { mutate: saveMaalIn, loading: isSubmitting } = useApiMutation(
    async ({ header, items }) => {
      const result = await createMaalIn(header);
      await addMaalInItems(result.maal_in.id, items);
      return result;
    },
    {
      successMessage: "Local Stock In saved",
      refreshOnSuccess: false,
    }
  );

  const handleSubmit = async () => {
    if (form.scraps.some((scrap) => !scrap.scrap_type_id || !scrap.weight || !scrap.rate)) {
      toast.error("Fill all scrap rows and rates");
      return;
    }

    const items = form.scraps.map((scrap) => {
      const material = scrapTypes.find(
        (entry) => String(entry.id) === String(scrap.scrap_type_id)
      )?.material_type || "";
      return {
        material,
        weight: Number(scrap.weight),
        rate: Number(scrap.rate),
        amount: Number(scrap.amount),
      };
    });

    try {
      await saveMaalIn({
        header: {
          date: form.date,
          supplier_name: "Local",
          source: "local",
          vehicle_number: null,
          notes: form.notes,
          created_by: "manager",
        },
        items,
      });
      setForm({
        date: today,
        notes: "",
        scraps: [{ scrap_type_id: "", weight: "", rate: 0, amount: 0 }],
      });
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  /* =========================
        UI
  ========================= */

  // Manager Stock In: Local purchases only (Feriwala/Kabadiwala have separate flows)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="px-4 sm:px-6">
          <CardTitle className="text-lg">Stock In</CardTitle>
          <CardDescription className="text-sm">
            Purchase entry (Local purchases only)
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 px-4 sm:px-6">
          {materialsResource.loading ? (
            <LoadingState label="Loading scrap types" />
          ) : materialsResource.error ? (
            <ErrorState
              error={materialsResource.error}
              onRetry={materialsResource.refetch}
              retrying={materialsResource.loading}
            />
          ) : scrapTypes.length === 0 ? (
            <EmptyState
              title="No scrap types available"
              message="Add a global material rate before recording Stock In."
            />
          ) : (
            <>

          {/* DATE */}
          <div>
            <Label>Date</Label>
            <Input
              type="date"
              value={form.date}
              onChange={(e) =>
                setForm((p) => ({ ...p, date: e.target.value }))
              }
            />
          </div>

          {/* SCRAPS */}
          <Label>Scrap Items</Label>

          {form.scraps.map((row, i) => (
            <div key={i} className="grid grid-cols-1 items-center gap-2 rounded-lg bg-muted p-2 sm:grid-cols-5 sm:gap-3 sm:bg-transparent sm:p-0">
              <select
                aria-label={`Scrap item ${i + 1} material`}
                className="h-9 min-w-0 rounded-md border border-input bg-input-background p-2"
                value={row.scrap_type_id}
                onChange={(e) =>
                  onScrapChange(i, "scrap_type_id", e.target.value)
                }
              >
                <option value="">Material</option>
                {scrapTypes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.material_type}
                  </option>
                ))}
              </select>

              <Input
                type="number"
                placeholder="Weight"
                value={row.weight}
                onChange={(e) =>
                  onScrapChange(i, "weight", e.target.value)
                }
              />

              {/* Manual rate entry for Local/Factory */}
              <Input
                type="number"
                placeholder="Rate"
                value={row.rate}
                onChange={(e) => onScrapChange(i, "rate", e.target.value)}
                readOnly={false}
              />

              <Input type="number" value={row.amount} readOnly />

              {form.scraps.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => removeRow(i)}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}

          <Button type="button" variant="outline" onClick={addRow}>
            <Plus className="mr-2" /> Add More
          </Button>

          <div className="text-right font-semibold">
            Total ₹{totalAmount.toLocaleString()}
          </div>

          {/* NOTES */}
          <div>
            <Label>Notes</Label>
            <Input
              value={form.notes}
              onChange={(e) =>
                setForm((p) => ({ ...p, notes: e.target.value }))
              }
            />
          </div>

          <Button onClick={handleSubmit} className="w-full" disabled={isSubmitting}>
            <Save className="mr-2" /> {isSubmitting ? 'Saving...' : 'Save Stock In'}
          </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
