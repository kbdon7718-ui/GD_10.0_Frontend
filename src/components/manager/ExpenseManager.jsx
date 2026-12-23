import React, { useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Plus, Save, X } from "lucide-react";
import { createExpense, listExpenses } from "../../api/expenses";
import { listFeriwalaBalances } from "../../api/feriwala";
import { listLabour, recordLabourWithdrawal } from "../../api/labour";
import { listVendorsWithRates } from "../../api/rates";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { formatDate } from "../../utils/dateFormat";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { CollectionPagination, usePaginatedItems } from "../ui/collection-pagination";

const EXPENSE_CATEGORIES = [
  "Godam",
  "Maintenance",
  "Labour",
  "Feriwala",
  "Kabadiwala",
  "Partner",
];

const normalizePaymentMode = (mode) => {
  if (!mode) return "Cash";
  if (mode === "UPI" || mode === "Bank Transfer") return "Bank";
  if (mode === "cash") return "Cash";
  if (mode === "bank") return "Bank";
  if (mode === "Cash" || mode === "Bank") return mode;
  return "Cash";
};

export function ExpenseManager() {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const expensesResource = useApiResource(listExpenses);
  const labourResource = useApiResource(listLabour);
  const feriwalaResource = useApiResource(listFeriwalaBalances);
  const kabadiwalaResource = useApiResource(listVendorsWithRates);

  const expenses = expensesResource.data?.expenses || [];
  const labours = labourResource.data?.labour || [];
  const feriwalas = feriwalaResource.data?.balances || [];
  const kabadiwalas = (kabadiwalaResource.data?.vendors || []).filter(
    (vendor) => vendor.type === "kabadiwala"
  );

  const [isAdding, setIsAdding] = useState(false);

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split("T")[0],
    category: "Godam",
    description: "",
    amount: "",
    transactionMode: "Cash",
    paymentTo: "",
    labour_id: null,
  });

  const { mutate: saveExpense, loading } = useApiMutation(
    async ({ payload, labourWithdrawal }) => {
      if (labourWithdrawal) {
        // Expense remains the primary record; preserve the historical best-effort
        // labour-history side effect without blocking the expense on failure.
        try {
          await recordLabourWithdrawal(labourWithdrawal);
        } catch (_error) {
          // The normalized primary expense error, if any, is surfaced below.
        }
      }
      return createExpense(payload);
    },
    {
      successMessage: "Payment recorded successfully",
      refreshOnSuccess: false,
    }
  );

  const resetForm = () => {
    setFormData({
      date: new Date().toISOString().split("T")[0],
      category: "Godam",
      description: "",
      amount: "",
      transactionMode: "Cash",
      paymentTo: "",
      labour_id: null,
    });
    setIsAdding(false);
  };

  /* ================= SUBMIT ================= */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const payload = {
      date: formData.date,
      category: formData.category,
      description: formData.description || "",
      amount: Number(formData.amount),
      payment_mode: normalizePaymentMode(formData.transactionMode),
      paid_to: "",
      labour_id: null,
      vendor_id: null,
      vendor_type: null,
    };
    let labourWithdrawal = null;

    if (formData.category === "Labour") {
      payload.labour_id = formData.labour_id;
      payload.paid_to =
        labours.find((labour) => labour.id === formData.labour_id)?.name || "";
      labourWithdrawal = {
        labour_id: formData.labour_id,
        date: formData.date,
        amount: Number(formData.amount),
        mode: normalizePaymentMode(formData.transactionMode),
      };
    }

    if (formData.category === "Feriwala") {
      const vendor = feriwalas.find(
        (item) => item.vendor_id === formData.paymentTo
      );
      payload.vendor_id = formData.paymentTo;
      payload.vendor_type = "feriwala";
      payload.paid_to = vendor?.vendor_name || "";
    }

    if (formData.category === "Kabadiwala") {
      const vendor = kabadiwalas.find(
        (item) => item.vendor_id === formData.paymentTo
      );
      payload.vendor_id = formData.paymentTo;
      payload.vendor_type = "kabadiwala";
      payload.paid_to = vendor?.vendor_name || "";
    }

    if (!["Labour", "Feriwala", "Kabadiwala"].includes(formData.category)) {
      payload.paid_to = formData.paymentTo;
    }

    try {
      await saveExpense({ payload, labourWithdrawal });
      resetForm();
      await expensesResource.refetch();
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  const totalExpenses = expenses.reduce(
    (sum, e) => sum + Number(e.amount || 0),
    0
  );
  const {
    paginatedItems: paginatedExpenses,
    paginationProps: expensesPagination,
  } = usePaginatedItems(expenses);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row justify-between gap-3">
            <div>
              <CardTitle className="text-lg">Daily Kharch </CardTitle>
              <CardDescription className="text-sm">
                
              </CardDescription>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-2">
              <div>
                <p className="text-xs text-gray-500">Total Expenses</p>
                <p className="text-red-600 font-semibold">
                  ₹{totalExpenses.toLocaleString()}
                </p>
              </div>
              {!isAdding && (
                <Button size="sm" onClick={() => setIsAdding(true)}>
                  <Plus className="mr-1 h-4 w-4" />
                  Add Expense
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-3 sm:px-6">
          {labourResource.loading || feriwalaResource.loading || kabadiwalaResource.loading ? (
            <LoadingState label="Loading payment options" className="mb-6" />
          ) : labourResource.error || feriwalaResource.error || kabadiwalaResource.error ? (
            <ErrorState
              error={labourResource.error || feriwalaResource.error || kabadiwalaResource.error}
              onRetry={() => Promise.all([
                labourResource.refetch(),
                feriwalaResource.refetch(),
                kabadiwalaResource.refetch(),
              ])}
              retrying={labourResource.loading || feriwalaResource.loading || kabadiwalaResource.loading}
              className="mb-6"
            />
          ) : null}
          {isAdding && (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 mb-6 p-3 sm:p-4 bg-gray-50 dark:bg-gray-900 rounded-lg"
            >
              {/* FORM — SAME AS YOUR STRUCTURE */}
              {/* (unchanged UI logic, already verified above) */}
              {/* … form fields exactly same as you pasted … */}
           
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {/* Category */}
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select
                    value={formData.category}
                    onValueChange={(value) =>
                      setFormData({
                        ...formData,
                        category: value,
                        paymentTo: "",
                        labour_id: null,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Amount */}
                <div className="space-y-2">
                  <Label>Amount (₹)</Label>
                  <Input
                    type="number"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        amount: e.target.value,
                      })
                    }
                    required
                  />
                </div>

                {/* Paid To / Labour */}
                {/* Paid To (Dynamic) */}
{formData.category === "Labour" && (
  <div className="space-y-2">
    <Label>Labour</Label>
    <Select
      value={formData.labour_id || ""}
      onValueChange={(id) => {
        const l = labours.find(x => x.id === id);
        setFormData({
          ...formData,
          labour_id: id,
          paymentTo: l?.name || ""
        });
      }}
    >
      <SelectTrigger>
        <SelectValue placeholder="Select Labour" />
      </SelectTrigger>
      <SelectContent>
        {labours.map(l => (
          <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
)}

{formData.category === "Feriwala" && (
  <div className="space-y-2">
    <Label>Feriwala</Label>
    <Select
      value={formData.paymentTo}
      onValueChange={(val) => setFormData({ ...formData, paymentTo: val })}
    >
      <SelectTrigger>
        <SelectValue placeholder="Select Feriwala" />
      </SelectTrigger>
      <SelectContent>
        {feriwalas.map(v => (
          <SelectItem key={v.vendor_id} value={v.vendor_id}>
            {v.vendor_name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
)}

{formData.category === "Kabadiwala" && (
  <div className="space-y-2">
    <Label>Kabadiwala</Label>
    <Select
      value={formData.paymentTo}
      onValueChange={(val) =>
        setFormData({ ...formData, paymentTo: val })
      }
    >
      <SelectTrigger>
        <SelectValue placeholder="Select Kabadiwala" />
      </SelectTrigger>
      <SelectContent>
        {kabadiwalas.map(v => (
          <SelectItem key={v.vendor_id} value={v.vendor_id}>
            {v.vendor_name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
)}


{!["Labour","Feriwala","Kabadiwala"].includes(formData.category) && (
  <div className="space-y-2">
    <Label>Paid To</Label>
    <Input
      value={formData.paymentTo}
      onChange={(e) =>
        setFormData({ ...formData, paymentTo: e.target.value })
      }
    />
  </div>
)}

                {/* Payment Mode */}
                <div className="space-y-2">
                  <Label>Payment Mode</Label>
                  <Select
                    value={formData.transactionMode}
                    onValueChange={(value) =>
                      setFormData({ ...formData, transactionMode: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Bank">Bank</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Note */}
                <div className="space-y-2">
                  <Label>Note</Label>
                  <Input
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    placeholder="Optional"
                  />
                </div>

                {/* Date (kept for backend compatibility) */}
                <div className="space-y-2">
                  <Label>Date</Label>
                  <Input
                    type="date"
                    value={formData.date}
                    onChange={(e) =>
                      setFormData({ ...formData, date: e.target.value })
                    }
                    required
                  />
                </div>

              </div>

              <div className="flex flex-col sm:flex-row gap-2 mt-4">
                <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                  <Save className="mr-2 h-4 w-4" />
                  {loading ? "Saving..." : "Save Expense"}
                </Button>
                <Button type="button" variant="outline" onClick={resetForm} className="w-full sm:w-auto">
                  <X className="mr-2 h-4 w-4" /> Cancel
                </Button>
              </div>
            </form>
          )}


          {expensesResource.loading ? (
            <LoadingState label="Loading expenses" className="mt-6" />
          ) : expensesResource.error ? (
            <ErrorState
              error={expensesResource.error}
              onRetry={expensesResource.refetch}
              retrying={expensesResource.loading}
              className="mt-6"
            />
          ) : expenses.length === 0 ? (
            <EmptyState
              title="No expenses yet"
              message="Add an expense to start tracking daily spending."
              className="mt-6"
            />
          ) : isDesktop ? (
            <div className="overflow-x-auto mt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Paid To</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenses.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center">
                        No expenses yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedExpenses.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>{formatDate(e.date)}</TableCell>
                        <TableCell>{e.category}</TableCell>
                        <TableCell>{e.description}</TableCell>
                        <TableCell>
                          ₹{Number(e.amount).toLocaleString()}
                        </TableCell>
                        <TableCell>{e.payment_mode}</TableCell>
                        <TableCell>{e.paid_to}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="space-y-3 mt-6">
              {expenses.length === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">No expenses yet</p>
              ) : (
                paginatedExpenses.map((e) => (
                  <Card key={e.id} className="w-full">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 truncate">{e.category || "—"}</p>
                          <p className="text-sm text-gray-500 truncate">{formatDate(e.date)}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs text-gray-500">Amount</p>
                          <p className="text-sm font-semibold text-gray-900">₹{Number(e.amount || 0).toLocaleString()}</p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <p className="text-xs text-gray-500">Description</p>
                        <p className="text-sm text-gray-900 break-words">{e.description || "—"}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500">Mode</p>
                          <p className="text-sm text-gray-900 truncate">{e.payment_mode || "—"}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500">Paid To</p>
                          <p className="text-sm text-gray-900 truncate">{e.paid_to || "—"}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}
          {!expensesResource.loading && !expensesResource.error && expenses.length > 0 ? (
            <CollectionPagination {...expensesPagination} label="Manager expenses" />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
