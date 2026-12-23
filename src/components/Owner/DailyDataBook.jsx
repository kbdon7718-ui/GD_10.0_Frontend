import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { Button } from "../ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../ui/popover";
import { Calendar as CalendarComponent } from "../ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Calendar,
  Download,
  ChevronLeft,
  ChevronRight,
  Edit,
  Trash2,
} from "lucide-react";
import { formatDate, getTodayISO } from "../../utils/dateFormat";
import { toast } from "sonner";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import { deleteExpense, getExpenseSummary, listExpenses, updateExpense } from "../../api/expenses";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { LoadingState } from "../ui/loading-state";
import { ErrorState } from "../ui/error-state";
import { EmptyState } from "../ui/empty-state";
import {
  CollectionPagination,
  usePaginatedItems,
} from "../ui/collection-pagination";

export function DailyDataBook() {
  const { setRefreshHandler } = usePageRefresh();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const todayISO = getTodayISO();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [filterDate, setFilterDate] = useState(todayISO);
  const [slideDir, setSlideDir] = useState("right");

  // Edit dialog
  const [editOpen, setEditOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);

  const {
    data: dailyData,
    loading,
    error,
    refetch,
  } = useApiResource(
    async () => {
      const [expenseResult, summaryResult] = await Promise.all([
        listExpenses({ date: filterDate }),
        getExpenseSummary({ start_date: filterDate, end_date: filterDate }),
      ]);

      return {
        expenses: expenseResult.expenses || [],
        summary: summaryResult.summary || null,
      };
    },
    { deps: [filterDate] }
  );

  const expenses = dailyData?.expenses || [];
  const summary = dailyData?.summary || null;
  const {
    paginatedItems: paginatedExpenses,
    paginationProps: expensesPagination,
  } = usePaginatedItems(expenses, { resetKey: filterDate });

  const { mutate: removeExpense } = useApiMutation(deleteExpense, {
    successMessage: "Expense deleted",
    errorMessage: (err) => err?.message || "Delete error",
    refreshOnSuccess: false,
  });

  const { mutate: saveExpense } = useApiMutation(updateExpense, {
    successMessage: "Expense updated",
    errorMessage: (err) => err?.message || "Update failed",
    refreshOnSuccess: false,
  });

  /* ================= DATE NAV ================= */

  const goToDate = (date, dir) => {
    setSlideDir(dir);
    setSelectedDate(date);
    setFilterDate(date.toLocaleDateString("en-CA"));
  };

  const prevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    goToDate(d, "left");
  };

  const nextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    goToDate(d, "right");
  };

  /* ================= DELETE ================= */

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this expense?")) return;

    try {
      await removeExpense(id);
      await refetch();
    } catch {
      // useApiMutation already displays the normalized error.
    }
  };

  /* ================= UPDATE ================= */

  const handleUpdate = async () => {
    if (!editingExpense) return;

    try {
      await saveExpense(editingExpense.id, editingExpense);
      setEditOpen(false);
      await refetch();
    } catch {
      // useApiMutation already displays the normalized error.
    }
  };

  const totalExpense = Number(summary?.total_amount || 0);

  /* ================= EXPORT ================= */
  const handleExport = () => {
    if (!expenses.length) {
      toast.error("No data to export");
      return;
    }
    // Prepare CSV header
    const header = [
      "Category",
      "Description",
      "Paid To",
      "Mode",
      "Amount",
      "Date"
    ];
    // Prepare CSV rows
    const rows = expenses.map((e) => [
      e.category,
      e.description,
      e.paid_to,
      e.payment_mode,
      e.amount,
      e.date ? formatDate(e.date) : ""
    ]);
    // Combine header and rows
    const csvContent = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    // Create blob and trigger download
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `expenses_${filterDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Exported as CSV");
  };

  // Refresh button handler
  useEffect(() => {
    const handleRefresh = async () => {
      await refetch();
      toast.success("Data refreshed");
    };

    setRefreshHandler(handleRefresh);
    return () => setRefreshHandler(null);
  }, [refetch, setRefreshHandler]);

  /* ================= UI ================= */


  return (
    <div className="space-y-6">

      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Daily Data Book
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
           
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2">
                <Calendar className="w-4 h-4" />
                {filterDate === todayISO ? "Today" : formatDate(filterDate)}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <CalendarComponent
                mode="single"
                selected={selectedDate}
                onSelect={(d) => d && goToDate(d, "right")}
              />
            </PopoverContent>
          </Popover>

          <Button size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 sm:mr-2" />
            <span className="hidden sm:inline">Export</span>
          </Button>
        </div>
      </div>

      {/* NOTEBOOK */}
      <div className="relative overflow-hidden">
        <button
          type="button"
          onClick={prevDay}
          className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-2"
          aria-label="Previous day"
          title="Previous day"
        >
          <ChevronLeft aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={nextDay}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-2"
          aria-label="Next day"
          title="Next day"
        >
          <ChevronRight aria-hidden="true" />
        </button>

        <div
          className={`transition-transform duration-300 ${
            slideDir === "left" ? "-translate-x-2" : "translate-x-2"
          }`}
        >
          <Card className="border-l-4 border-danger bg-card shadow-md">
            <CardHeader className="border-b">
              <CardTitle className="flex justify-between">
                <span>{formatDate(filterDate)}</span>
                <span className="text-red-600">
                  Total ₹{totalExpense.toLocaleString()}
                </span>
              </CardTitle>
            </CardHeader>

            <CardContent>
              {loading ? (
                <LoadingState rows={4} label="Loading daily expenses" />
              ) : error ? (
                <ErrorState
                  error={error}
                  title="Unable to load daily expenses"
                  onRetry={refetch}
                  retrying={loading}
                />
              ) : expenses.length === 0 ? (
                <EmptyState
                  title="No entries for this day"
                  message="Expenses recorded for this date will appear here."
                  className="border-0 bg-transparent"
                />
              ) : (
                <>
                  {isDesktop ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Category</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Paid To</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody>
                        {paginatedExpenses.map((e) => (
                          <TableRow key={e.id}>
                            <TableCell>{e.category}</TableCell>
                            <TableCell>{e.description}</TableCell>
                            <TableCell>{e.paid_to}</TableCell>
                            <TableCell>{e.payment_mode}</TableCell>
                            <TableCell className="text-red-600 font-semibold">
                              ₹{Number(e.amount).toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex gap-2 justify-end">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setEditingExpense(e);
                                    setEditOpen(true);
                                  }}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleDelete(e.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <div className="space-y-3">
                      {paginatedExpenses.map((e) => (
                        <Card key={e.id} className="border">
                          <CardHeader className="pb-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <CardTitle className="text-base truncate">
                                  {e.category}
                                </CardTitle>
                                <p className="text-sm text-gray-600 break-words">
                                  {e.description || "—"}
                                </p>
                              </div>
                              <div className="text-right">
                                <div className="text-lg font-semibold text-red-600">
                                  ₹{Number(e.amount).toLocaleString()}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {e.payment_mode || "—"}
                                </div>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="pt-0">
                            <div className="grid grid-cols-2 gap-3 text-sm">
                              <div>
                                <div className="text-xs text-gray-500">Paid To</div>
                                <div className="font-medium break-words">
                                  {e.paid_to || "—"}
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingExpense(e);
                                  setEditOpen(true);
                                }}
                              >
                                <Edit className="w-4 h-4 mr-2" /> Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleDelete(e.id)}
                              >
                                <Trash2 className="w-4 h-4 mr-2" /> Delete
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                  <CollectionPagination
                    {...expensesPagination}
                    label="Daily expenses"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* EDIT DIALOG */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Expense</DialogTitle>
          </DialogHeader>

          {editingExpense && (
            <div className="space-y-4">
              <div>
                <Label>Category</Label>
                <Input
                  value={editingExpense.category}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, category: e.target.value })
                  }
                />
              </div>

              <div>
                <Label>Description</Label>
                <Input
                  value={editingExpense.description}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, description: e.target.value })
                  }
                />
              </div>

              <div>
                <Label>Paid To</Label>
                <Input
                  value={editingExpense.paid_to}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, paid_to: e.target.value })
                  }
                />
              </div>

              <div>
                <Label>Amount</Label>
                <Input
                  type="number"
                  value={editingExpense.amount}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, amount: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleUpdate}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
