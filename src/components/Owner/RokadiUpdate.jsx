// src/components/Owner/RokadiUpdate.jsx

import { useEffect, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "../ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../ui/select";
import { Wallet, Plus } from "lucide-react";
import { toast } from "sonner";
import { formatINR } from "../../utils/currencyFormat";
import { OwnerReadOnlyBadge } from "./OwnerBadge";
import { ResizableHistoryModal } from "./ResizableHistoryModal";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { LoadingState } from "../ui/loading-state";
import { ErrorState } from "../ui/error-state";
import { EmptyState } from "../ui/empty-state";
import {
  CollectionPagination,
  usePaginatedItems,
} from "../ui/collection-pagination";
import {
  addRokadiTransaction,
  listBankRokadiHistory,
  listCashRokadiHistory,
  listRokadiAccounts,
} from "../../api/rokadi";

export function RokadiUpdate() {
  const { setRefreshHandler } = usePageRefresh();

  const {
    data: accountsResult,
    loading,
    error,
    refetch: loadRokadi,
  } = useApiResource(listRokadiAccounts);
  const {
    data: cashHistoryResult,
    loading: cashLoading,
    error: cashError,
    refetch: loadCashHistory,
  } = useApiResource(listCashRokadiHistory, { immediate: false });
  const {
    data: bankHistoryResult,
    loading: bankLoading,
    error: bankError,
    refetch: loadBankHistory,
  } = useApiResource(listBankRokadiHistory, { immediate: false });

  const accounts = accountsResult?.accounts || [];
  const cashAccounts = accounts.filter((account) => account.account_type === "cash");
  const bankAccounts = accounts.filter((account) => account.account_type === "bank");
  const cashTransactions = cashHistoryResult?.transactions || [];
  const bankTransactions = bankHistoryResult?.transactions || [];

  const [cashHistoryOpen, setCashHistoryOpen] = useState(false);
  const [bankHistoryOpen, setBankHistoryOpen] = useState(false);
  const {
    paginatedItems: paginatedCashAccounts,
    paginationProps: cashAccountsPagination,
  } = usePaginatedItems(cashAccounts);
  const {
    paginatedItems: paginatedBankAccounts,
    paginationProps: bankAccountsPagination,
  } = usePaginatedItems(bankAccounts);
  const {
    paginatedItems: paginatedCashTransactions,
    paginationProps: cashTransactionsPagination,
  } = usePaginatedItems(cashTransactions, { resetKey: cashHistoryOpen });
  const {
    paginatedItems: paginatedBankTransactions,
    paginationProps: bankTransactionsPagination,
  } = usePaginatedItems(bankTransactions, { resetKey: bankHistoryOpen });

  /* ================= ADD CASH CREDIT ================= */
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    account_id: "",
    amount: "",
    date: new Date().toISOString().split("T")[0],
    note: "",
  });

  const { mutate: addCash, loading: addingCash } = useApiMutation(
    addRokadiTransaction,
    {
      successMessage: "Cash added successfully",
      onSuccess: () => {
        setAddOpen(false);
        setAddForm({
          account_id: "",
          amount: "",
          date: new Date().toISOString().split("T")[0],
          note: "",
        });
      },
    }
  );

  useEffect(() => {
    const refreshRokadi = () => loadRokadi().catch(() => {});
    setRefreshHandler(refreshRokadi);
    return () => setRefreshHandler(null);
  }, [loadRokadi, setRefreshHandler]);

  const submitAddCash = () => {
    if (!addForm.account_id || !addForm.amount) {
      toast.error("Select account & amount");
      return;
    }

    addCash({
      account_id: addForm.account_id,
      type: "credit",
      amount: Number(addForm.amount),
      category: "manual_cash",
      reference: addForm.note,
      date: addForm.date,
    }).catch(() => {});
  };

  // ================= EXPORT TO CSV (COMMON) =================
const exportToCSV = (rows, filename) => {
  if (!rows || rows.length === 0) {
    toast.error("No data to export");
    return;
  }

  const headers = ["Date", "Account", "Particulars", "Debit", "Credit"];

  const csvRows = [
    headers.join(","), // header row
    ...rows.map(r =>
      [
        new Date(r.date).toLocaleDateString(),
        r.account_name || "",
        `"${(r.reference || r.category || "").replace(/"/g, '""')}"`,
        r.type === "debit" ? r.amount : "",
        r.type === "credit" ? r.amount : "",
      ].join(",")
    ),
  ];

  const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
  const url = window.URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();

  window.URL.revokeObjectURL(url);
};

  const cashTotal = cashAccounts.reduce((s, a) => s + Number(a.balance || 0), 0);
  const bankTotal = bankAccounts.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalRokadi = cashTotal + bankTotal;

  if (loading) {
    return <LoadingState label="Loading cash book accounts" />;
  }
  if (error) {
    return <ErrorState error={error} onRetry={loadRokadi} retrying={loading} />;
  }

  return (
    <div className="space-y-6">

      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Cash Book</h2>
          <p className="text-sm text-muted-foreground">Cash & bank position</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <OwnerReadOnlyBadge />
        </div>
      </div>

      {/* TOTAL */}
      <Card className="border-2 border-green-200 bg-green-50">
        <CardHeader className="flex flex-row justify-between items-center pb-2">
          <div>
            <CardTitle className="text-primary text-base sm:text-lg">Total Cash</CardTitle>
            <CardDescription className="text-xs sm:text-sm">Cash + Bank</CardDescription>
          </div>
          <Wallet className="w-6 h-6 sm:w-8 sm:h-8 text-primary" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl sm:text-3xl font-bold text-primary">
            {formatINR(totalRokadi)}
          </div>
        </CardContent>
      </Card>

      {/* CASH */}
     <Card>
        <CardHeader className="flex flex-row justify-between items-start gap-3">
          <div className="min-w-0">
            <CardTitle>Cash in Hand</CardTitle>
            <CardDescription>Manual credit only</CardDescription>
          </div>

          <div className="text-right">
            <div className="text-xs text-gray-500">Total</div>
            <div className="text-xl sm:text-2xl font-bold">
              {loading ? "…" : formatINR(cashTotal)}
            </div>
          </div>

          <div className="flex gap-2">
            {cashAccounts.length > 0 && (
              <>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    setCashHistoryOpen(true);
                    loadCashHistory().catch(() => {});
                  }}
                >
                  History
                </Button>
                <ResizableHistoryModal
                  isOpen={cashHistoryOpen}
                  onClose={() => setCashHistoryOpen(false)}
                  title="Cash History"
                  defaultWidth={900}
                  defaultHeight={600}
                >
                  <div className="space-y-4">
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          exportToCSV(
                            cashTransactions,
                            `Cash_History_${new Date().toISOString().slice(0,10)}.csv`
                          )
                        }
                      >
                        Export CSV
                      </Button>
                    </div>

                    {cashLoading ? (
                      <LoadingState variant="spinner" label="Loading cash history" />
                    ) : cashError ? (
                      <ErrorState
                        error={cashError}
                        onRetry={() => loadCashHistory().catch(() => {})}
                        retrying={cashLoading}
                      />
                    ) : cashTransactions.length === 0 ? (
                      <EmptyState
                        title="No cash transactions"
                        message="Cash transaction history will appear here."
                      />
                    ) : (
                      <div className="overflow-hidden rounded-md border">
                        <div className="divide-y">
                          {paginatedCashTransactions.map((t) => {
                            const particulars = t.reference || t.category || "—";
                            const isDebit = t.type === "debit";
                            const amount = Number(t.amount || 0);

                            return (
                              <div key={t.id} className="px-3 py-3 sm:px-4">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-foreground">
                                      {new Date(t.date).toLocaleDateString()}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground break-words">
                                      {particulars}
                                    </p>
                                  </div>

                                  <div className="shrink-0 text-right">
                                    <p
                                      className={`text-sm font-semibold ${
                                        isDebit ? "text-red-600" : "text-green-600"
                                      }`}
                                    >
                                      {formatINR(amount)}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      {isDebit ? "Debit" : "Credit"}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {!cashLoading &&
                      !cashError &&
                      cashTransactions.length > 0 && (
                        <CollectionPagination
                          {...cashTransactionsPagination}
                          label="Cash transaction history"
                        />
                      )}
                  </div>
                </ResizableHistoryModal>
              </>
            )}

          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Add Cash
              </Button>
            </DialogTrigger>

            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Cash (Credit)</DialogTitle>
              </DialogHeader>

              <div className="space-y-3">
                <div>
                  <Label>Cash Account</Label>
                  <Select
                    value={addForm.account_id}
                    onValueChange={(v) =>
                      setAddForm({ ...addForm, account_id: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select cash account" />
                    </SelectTrigger>
                    <SelectContent>
                      {cashAccounts.map(a => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.account_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Amount</Label>
                  <Input
                    type="number"
                    value={addForm.amount}
                    onChange={(e) =>
                      setAddForm({ ...addForm, amount: e.target.value })
                    }
                  />
                </div>

                <div>
                  <Label>Date</Label>
                  <Input
                    type="date"
                    value={addForm.date}
                    onChange={(e) =>
                      setAddForm({ ...addForm, date: e.target.value })
                    }
                  />
                </div>

                <div>
                  <Label>Note</Label>
                  <Input
                    value={addForm.note}
                    onChange={(e) =>
                      setAddForm({ ...addForm, note: e.target.value })
                    }
                  />
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={submitAddCash} disabled={addingCash}>
                {addingCash ? "Adding..." : "Add Cash"}
              </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cashAccounts.length === 0 ? (
              <EmptyState
                className="sm:col-span-2 lg:col-span-3"
                title="No cash accounts"
                message="Cash accounts will appear here when available."
              />
            ) : (
              paginatedCashAccounts.map(a => {
                const amount = Number(a.balance);
                const amountColor = amount >= 0 ? "text-primary" : "text-red-600";
                return (
                  <Card key={a.id}>
                    <CardHeader>
                      <CardTitle className="text-sm">{a.account_name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className={`text-2xl font-semibold ${amountColor}`}>
                        {formatINR(amount)}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
          {cashAccounts.length > 0 && (
            <CollectionPagination
              {...cashAccountsPagination}
              label="Cash accounts"
            />
          )}
        </CardContent>
      </Card>

      {/* BANK */}
      <Card>
        <CardHeader className="flex flex-row justify-between items-start gap-3">
          <div className="min-w-0">
            <CardTitle>Bank</CardTitle>
            <CardDescription>Bank position</CardDescription>
          </div>

          <div className="text-right">
            <div className="text-xs text-gray-500">Total</div>
            <div className="text-xl sm:text-2xl font-bold">
              {loading ? "…" : formatINR(bankTotal)}
            </div>
          </div>

          {bankAccounts.length > 0 && (
            <>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => {
                  setBankHistoryOpen(true);
                  loadBankHistory().catch(() => {});
                }}
              >
                History
              </Button>
              <ResizableHistoryModal
                isOpen={bankHistoryOpen}
                onClose={() => setBankHistoryOpen(false)}
                title="Bank Statement"
                defaultWidth={900}
                defaultHeight={600}
              >
                <div className="space-y-4">
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        exportToCSV(
                          bankTransactions,
                          `Bank_History_${new Date().toISOString().slice(0,10)}.csv`
                        )
                      }
                    >
                      Export CSV
                    </Button>
                  </div>

                  {bankLoading ? (
                    <LoadingState variant="spinner" label="Loading bank history" />
                  ) : bankError ? (
                    <ErrorState
                      error={bankError}
                      onRetry={() => loadBankHistory().catch(() => {})}
                      retrying={bankLoading}
                    />
                  ) : bankTransactions.length === 0 ? (
                    <EmptyState
                      title="No bank transactions"
                      message="Bank transaction history will appear here."
                    />
                  ) : (
                    <div className="overflow-hidden rounded-md border">
                      <div className="divide-y">
                        {paginatedBankTransactions.map((t) => {
                          const particulars = t.reference || t.category || "—";
                          const isDebit = t.type === "debit";
                          const amount = Number(t.amount || 0);

                          return (
                            <div key={t.id} className="px-3 py-3 sm:px-4">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-foreground">
                                    {new Date(t.date).toLocaleDateString()}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted-foreground break-words">
                                    {particulars}
                                  </p>
                                </div>

                                <div className="shrink-0 text-right">
                                  <p
                                    className={`text-sm font-semibold ${
                                      isDebit ? "text-red-600" : "text-green-600"
                                    }`}
                                  >
                                    {formatINR(amount)}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {isDebit ? "Debit" : "Credit"}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {!bankLoading &&
                    !bankError &&
                    bankTransactions.length > 0 && (
                      <CollectionPagination
                        {...bankTransactionsPagination}
                        label="Bank transaction history"
                      />
                    )}
                </div>
              </ResizableHistoryModal>
            </>
          )}
        </CardHeader>

        <CardContent>
          {bankAccounts.length === 0 ? (
            <EmptyState
              title="No bank accounts"
              message="Bank accounts will appear here when available."
            />
          ) : (
            paginatedBankAccounts.map(b => {
              const amount = Number(b.balance);
              const amountColor = amount >= 0 ? "text-primary" : "text-red-600";
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between border-b py-2"
                >
                  <div>
                    <p className="font-medium">{b.account_name}</p>
                    <p className="text-sm text-gray-500">
                      {b.account_number || "—"}
                    </p>
                  </div>
                  <div className={`text-xl font-semibold ${amountColor}`}>
                    {formatINR(amount)}
                  </div>
                </div>
              );
            })
          )}
          {bankAccounts.length > 0 && (
            <CollectionPagination
              {...bankAccountsPagination}
              label="Bank accounts"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default RokadiUpdate;
