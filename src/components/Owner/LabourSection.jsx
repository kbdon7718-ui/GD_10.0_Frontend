import { useEffect, useState } from "react";
import {
  CollectionPagination,
  usePaginatedItems,
} from "../ui/collection-pagination";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Plus,
  User,
  Truck,
  FileSpreadsheet,
  Edit,
  Trash2,
} from "lucide-react";
import { formatINR } from "../../utils/currencyFormat";
import { toast } from "sonner";
import { OwnerReadOnlyBadge } from "./OwnerBadge";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { ResizableHistoryModal } from "./ResizableHistoryModal";
import {
  addLabour,
  deleteLabour,
  getLabourHistory,
  getLabourSalarySummary,
  listLabour,
  updateLabour,
} from "../../api/labour";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { usePageRefresh } from "../../utils/pageRefreshContext";

export function LabourSection() {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { setRefreshHandler } = usePageRefresh();
  const labourResource = useApiResource(listLabour);
  const summaryResource = useApiResource(getLabourSalarySummary, {
    immediate: false,
  });
  const ledgerResource = useApiResource(getLabourHistory, { immediate: false });

  const labours = labourResource.data?.labour || [];
  const salarySummary = summaryResource.data?.summary || [];
  const ledgerEntries = ledgerResource.data?.entries || [];
  const ledgerTotals = ledgerResource.data?.totals || null;

  const [activeTab, setActiveTab] = useState("labour");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerWorker, setLedgerWorker] = useState(null);

  const [newWorker, setNewWorker] = useState({
    name: "",
    contact: "",
    worker_type: "Labour",
    daily_wage: 0,
    monthly_salary: 0,
  });

  const { mutate: addWorker, loading: addLoading } = useApiMutation(addLabour, {
    successMessage: "Labour added",
    refreshOnSuccess: false,
  });
  const { mutate: saveWorker, loading: updateLoading } = useApiMutation(
    ({ id, payload }) => updateLabour(id, payload),
    { successMessage: "Worker updated", refreshOnSuccess: false }
  );
  const { mutate: removeWorker, loading: deleteLoading } = useApiMutation(
    deleteLabour,
    { successMessage: "Worker deleted", refreshOnSuccess: false }
  );

  useEffect(() => {
    if (activeTab === "summary") {
      summaryResource.refetch().catch(() => {});
    }
  }, [activeTab, summaryResource.refetch]);

  useEffect(() => {
    const handleRefresh = async () => {
      await labourResource.refetch();
      if (activeTab === "summary") await summaryResource.refetch();
    };

    setRefreshHandler(handleRefresh);
    return () => setRefreshHandler(null);
  }, [activeTab, labourResource.refetch, setRefreshHandler, summaryResource.refetch]);

  /* ================= ADD ================= */

  const handleAddWorker = async () => {
    if (!newWorker.name) {
      toast.error("Please enter Name");
      return;
    }

    const monthly = Number(newWorker.monthly_salary || 0);
    const daily = Number(newWorker.daily_wage || 0);

    if (monthly <= 0 && daily <= 0) {
      toast.error("Enter Monthly Salary or Daily Salary");
      return;
    }

    try {
      await addWorker(newWorker);
      setIsAddDialogOpen(false);
      setNewWorker({
        name: "",
        contact: "",
        worker_type: "Labour",
        daily_wage: 0,
        monthly_salary: 0,
      });
      await labourResource.refetch();
    } catch (_error) {
      // useApiMutation surfaces the normalized error message.
    }
  };

  /* ================= EDIT / DELETE ================= */

  const openEditWorker = (worker) => {
    setEditingWorker({ ...worker });
    setEditOpen(true);
  };

  const handleUpdateWorker = async () => {
    if (!editingWorker) return;
    try {
      await saveWorker({ id: editingWorker.id, payload: editingWorker });
      setEditOpen(false);
      await labourResource.refetch();
      if (activeTab === "summary") await summaryResource.refetch();
    } catch (_error) {
      // useApiMutation surfaces the normalized error message.
    }
  };

  const handleDeleteWorker = async () => {
    if (!editingWorker || !window.confirm("Delete this worker? This cannot be undone.")) return;

    try {
      await removeWorker(editingWorker.id);
      setEditOpen(false);
      await labourResource.refetch();
      if (activeTab === "summary") await summaryResource.refetch();
    } catch (_error) {
      // useApiMutation surfaces the normalized error message.
    }
  };

  /* ================= FILTER ================= */

  const labourWorkers = labours.filter((w) => w.worker_type === "Labour");
  const contractors = labours.filter((w) => w.worker_type === "Contractor");

  const ledgerRows = ledgerEntries.map((entry, index) => {
    const amount = Number(entry.amount ?? 0);
    const desktopDelta =
      entry.entry_type === "Salary"
        ? amount
        : entry.entry_type === "Payment"
          ? -amount
          : Number(entry.delta ?? 0);

    return { entry, index, amount, desktopDelta };
  });
  let desktopLedgerBalance = 0;
  let mobileLedgerBalance = 0;
  ledgerRows.forEach((row) => {
    desktopLedgerBalance += row.desktopDelta;
    mobileLedgerBalance += row.entry.entry_type === "Salary" ? row.amount : -row.amount;
    row.desktopBalance = desktopLedgerBalance;
    row.mobileBalance = mobileLedgerBalance;
  });

  const {
    paginatedItems: paginatedLabourWorkers,
    paginationProps: labourPagination,
  } = usePaginatedItems(labourWorkers);
  const {
    paginatedItems: paginatedContractors,
    paginationProps: contractorPagination,
  } = usePaginatedItems(contractors);
  const {
    paginatedItems: paginatedSalarySummary,
    paginationProps: salarySummaryPagination,
  } = usePaginatedItems(salarySummary);
  const {
    paginatedItems: paginatedLedgerRows,
    paginationProps: ledgerPagination,
  } = usePaginatedItems(ledgerRows, { resetKey: ledgerWorker?.id });

  /* ================= LEDGER ================= */

  const getDisplayName = (obj) => {
    const name =
      obj?.name ??
      obj?.labour_name ??
      obj?.worker_name ??
      obj?.full_name ??
      obj?.labour?.name ??
      obj?.worker?.name;

    return typeof name === "string" && name.trim().length > 0 ? name : "—";
  };

  const loadLedger = (worker) => {
    setLedgerWorker(worker);
    setLedgerOpen(true);
    ledgerResource.refetch(worker.id).catch(() => {});
  };

  const closeLedger = () => {
    setLedgerOpen(false);
    setLedgerWorker(null);
    ledgerResource.setData(null);
  };

  /* ================= UI ================= */

  // Mobile rendering helper: stacked key/value rows instead of desktop tables.
  // Keeps business logic identical; only changes layout for < md.
  const KV = ({ label, value, className = "" }) => (
    <div className={`min-w-0 ${className}`}>
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-sm text-gray-900 dark:text-white truncate">{value ?? "—"}</p>
    </div>
  );

  return (
    <div className="space-y-6">

      {/* HEADER */}
      {/*
        Mobile-first header:
        - Stack actions vertically on phones.
        - Keep a single row only on `sm+`.
      */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
         {/* <h2 className="text-gray-900 dark:text-white mb-1">
            Labour & Contractor Register
          </h2>
          <p className="text-gray-500 dark:text-gray-400">
            Notebook-style labour records
          </p>*/}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <div className="w-fit">
            <OwnerReadOnlyBadge />
          </div>

          <Button
            onClick={() => setIsAddDialogOpen(true)}
            className="w-full sm:w-auto"
            disabled={addLoading}
          >
            <Plus className="w-4 h-4 mr-1" /> Add Labour
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        {/*
          Mobile UX fix:
          - Avoid `w-max` which can force horizontal scrolling on long tab labels.
          - Use full-width grid so tabs wrap/fit within viewport.
        */}
        <TabsList className="grid w-full grid-cols-3 mb-4">
          <TabsTrigger value="labour" className="text-xs sm:text-sm">
            <User className="w-4 h-4 mr-1 hidden sm:inline" />Labours
          </TabsTrigger>
          <TabsTrigger value="contractor" className="text-xs sm:text-sm">
            <Truck className="w-4 h-4 mr-1 hidden sm:inline" />Contractors
          </TabsTrigger>
          <TabsTrigger value="summary" className="text-xs sm:text-sm">
            <FileSpreadsheet className="w-4 h-4 mr-1 hidden sm:inline" />Salary Summary
          </TabsTrigger>
        </TabsList>

        {/* NOTEBOOK PAGE */}
        <Card className="bg-white dark:bg-gray-900 border-l-4 border-red-300 shadow-md">
          <CardHeader className="border-b bg-white dark:bg-gray-800">
            <CardTitle>
              {activeTab === "labour" && "Labour Register"}
              {activeTab === "contractor" && "Contractor Register"}
              {activeTab === "summary" && "Salary Summary Register"}
            </CardTitle>
          </CardHeader>

          <CardContent className="pt-4">
            {/* LABOUR */}
            <TabsContent value="labour">
              {labourResource.loading ? (
                <LoadingState label="Loading workers" />
              ) : labourResource.error ? (
                <ErrorState
                  error={labourResource.error}
                  onRetry={labourResource.refetch}
                  retrying={labourResource.loading}
                />
              ) : labourWorkers.length === 0 ? (
                <EmptyState title="No workers" message="No labour workers found." />
              ) : isDesktop ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Monthly Salary</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead className="text-center">History</TableHead>
                        <TableHead className="text-center">Edit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {labourWorkers.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                            No workers
                          </TableCell>
                        </TableRow>
                      ) : (
                        paginatedLabourWorkers.map((w) => (
                          <TableRow key={w.id}>
                            <TableCell>{w.name}</TableCell>
                            <TableCell>{formatINR(w.monthly_salary)}</TableCell>
                            <TableCell>{w.contact || "—"}</TableCell>
                            <TableCell className="text-center">
                              <Button size="sm" variant="outline" onClick={() => loadLedger(w)}>
                                History
                              </Button>
                            </TableCell>
                            <TableCell className="text-center">
                              <Button size="sm" variant="outline" onClick={() => openEditWorker(w)}>
                                <Edit className="w-4 h-4 mr-1" /> Edit
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="space-y-3">
                  {labourWorkers.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6 text-center">No workers found</p>
                  ) : (
                    paginatedLabourWorkers.map((w) => (
                      <Card key={w.id} className="w-full">
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-gray-900 dark:text-white truncate">{w.name}</p>
                            </div>
                            <div className="shrink-0 flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => loadLedger(w)}
                              >
                                History
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditWorker(w)}
                              >
                                <Edit className="w-4 h-4 mr-1" /> Edit
                              </Button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <KV label="Contact" value={w.contact} />
                            <KV label="Monthly Salary" value={formatINR(w.monthly_salary)} />
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}
              {!labourResource.loading && !labourResource.error && labourWorkers.length > 0 ? (
                <CollectionPagination {...labourPagination} label="Labour workers" />
              ) : null}
            </TabsContent>

            {/* CONTRACTOR */}
            <TabsContent value="contractor">
              {labourResource.loading ? (
                <LoadingState label="Loading contractors" />
              ) : labourResource.error ? (
                <ErrorState
                  error={labourResource.error}
                  onRetry={labourResource.refetch}
                  retrying={labourResource.loading}
                />
              ) : contractors.length === 0 ? (
                <EmptyState title="No contractors" message="No contractors found." />
              ) : isDesktop ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Per Kg Rate</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {contractors.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                            No contractors
                          </TableCell>
                        </TableRow>
                      ) : (
                        paginatedContractors.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell>{c.name}</TableCell>
                            <TableCell>{c.contact}</TableCell>
                            <TableCell>{c.role}</TableCell>
                            <TableCell>{formatINR(c.per_kg_rate)}</TableCell>
                            <TableCell className="text-right">
                              <Button size="sm" variant="outline" onClick={() => openEditWorker(c)}>
                                <Edit className="w-4 h-4 mr-1" /> Edit
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="space-y-3">
                  {contractors.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6 text-center">No contractors found</p>
                  ) : (
                    paginatedContractors.map((c) => (
                      <Card key={c.id} className="w-full">
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-gray-900 dark:text-white truncate">{c.name}</p>
                              <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{c.role || "—"}</p>
                            </div>
                            <Button size="sm" variant="outline" onClick={() => openEditWorker(c)} className="shrink-0">
                              <Edit className="w-4 h-4 mr-1" /> Edit
                            </Button>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <KV label="Contact" value={c.contact} />
                            <KV label="Per Kg Rate" value={formatINR(c.per_kg_rate)} />
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              )}
              {!labourResource.loading && !labourResource.error && contractors.length > 0 ? (
                <CollectionPagination {...contractorPagination} label="Contractors" />
              ) : null}
            </TabsContent>

            {/* SUMMARY */}
            <TabsContent value="summary">
              {summaryResource.loading ? (
                <LoadingState label="Loading salary summary" />
              ) : summaryResource.error ? (
                <ErrorState
                  error={summaryResource.error}
                  onRetry={() => summaryResource.refetch().catch(() => {})}
                  retrying={summaryResource.loading}
                />
              ) : salarySummary.length === 0 ? (
                <EmptyState title="No summary" message="No salary summary is available." />
              ) : (
                <>
                  {isDesktop ? (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Joining Date</TableHead>
                            <TableHead>Present Days</TableHead>
                            <TableHead>Total Earned</TableHead>
                            <TableHead>Total Paid</TableHead>
                            <TableHead>Remaining</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {salarySummary.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                                No summary
                              </TableCell>
                            </TableRow>
                          ) : (
                            paginatedSalarySummary.map((r) => (
                              <TableRow key={r.labour_id}>
                                <TableCell>{getDisplayName(r)}</TableCell>
                                <TableCell>
                                  {r.joining_date
                                    ? new Date(r.joining_date).toLocaleDateString()
                                    : "—"}
                                </TableCell>
                                <TableCell>{r.present_days}</TableCell>
                                <TableCell>{formatINR(r.total_earned)}</TableCell>
                                <TableCell>{formatINR(r.total_paid)}</TableCell>
                                <TableCell className={r.net_balance >= 0 ? "text-green-600" : "text-red-600"}>
                                  {formatINR(r.net_balance)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {salarySummary.length === 0 ? (
                        <p className="text-sm text-gray-500 py-6 text-center">No summary available</p>
                      ) : (
                        paginatedSalarySummary.map((r) => (
                          <Card key={r.labour_id} className="w-full">
                            <CardContent className="p-4 space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="font-semibold text-gray-900 dark:text-white truncate">{getDisplayName(r)}</p>
                                  <p className="text-sm text-gray-500 dark:text-gray-400">
                                    Joining: {r.joining_date ? new Date(r.joining_date).toLocaleDateString() : "—"}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-xs text-gray-500 dark:text-gray-400">Remaining</p>
                                  <p className={`text-sm font-semibold ${r.net_balance >= 0 ? "text-green-600" : "text-red-600"}`}>
                                    {formatINR(r.net_balance)}
                                  </p>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                <KV label="Present Days" value={r.present_days} />
                                <KV label="Total Earned" value={formatINR(r.total_earned)} />
                                <KV label="Total Paid" value={formatINR(r.total_paid)} />
                              </div>
                            </CardContent>
                          </Card>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
              {!summaryResource.loading && !summaryResource.error && salarySummary.length > 0 ? (
                <CollectionPagination {...salarySummaryPagination} label="Salary summary" />
              ) : null}
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>

      {/* EDIT DIALOG (UNCHANGED LOGIC) */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Worker</DialogTitle>
          </DialogHeader>

          {editingWorker && (
            <div className="space-y-3">
              <Label>Name</Label>
              <Input value={editingWorker.name} onChange={(e) => setEditingWorker({ ...editingWorker, name: e.target.value })} />

              <Label>Contact</Label>
              <Input value={editingWorker.contact} onChange={(e) => setEditingWorker({ ...editingWorker, contact: e.target.value })} />

              <Label>Monthly Salary</Label>
              <Input type="number" value={editingWorker.monthly_salary} onChange={(e) => setEditingWorker({ ...editingWorker, monthly_salary: Number(e.target.value) })} />
            </div>
          )}

          <DialogFooter className="flex justify-between">
            <Button variant="destructive" onClick={handleDeleteWorker} disabled={deleteLoading}>
              <Trash2 className="w-4 h-4 mr-1" /> Delete
            </Button>
            <Button onClick={handleUpdateWorker} disabled={updateLoading}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ADD WORKER DIALOG */}
<Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
  <DialogContent className="max-h-[90dvh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle>Add Labour</DialogTitle>
    </DialogHeader>

    <div className="space-y-3">
      <div>
        <Label>Name *</Label>
        <Input
          value={newWorker.name}
          onChange={(e) =>
            setNewWorker({ ...newWorker, name: e.target.value })
          }
        />
      </div>

      <div>
        <Label>Monthly Salary (₹)</Label>
        <Input
          type="number"
          value={newWorker.monthly_salary}
          onChange={(e) =>
            setNewWorker({
              ...newWorker,
              monthly_salary: Number(e.target.value),
            })
          }
        />
      </div>

      <div>
        <Label>Daily Salary (₹)</Label>
        <Input
          type="number"
          value={newWorker.daily_wage}
          onChange={(e) =>
            setNewWorker({
              ...newWorker,
              daily_wage: Number(e.target.value),
            })
          }
        />
      </div>

      <div>
        <Label>Contact</Label>
        <Input
          value={newWorker.contact}
          onChange={(e) =>
            setNewWorker({ ...newWorker, contact: e.target.value })
          }
        />
      </div>
    </div>

    <DialogFooter>
      <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
        Cancel
      </Button>
      <Button onClick={handleAddWorker} disabled={addLoading}>Add Labour</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

      {/* LABOUR LEDGER MODAL */}
      <ResizableHistoryModal
        isOpen={ledgerOpen}
        onClose={closeLedger}
        title={ledgerWorker ? `Ledger — ${getDisplayName(ledgerWorker)}` : "Ledger"}
        defaultWidth={1000}
        defaultHeight={650}
      >
        {ledgerResource.loading ? (
          <LoadingState variant="spinner" label="Loading worker ledger" />
        ) : ledgerResource.error ? (
          <ErrorState
            error={ledgerResource.error}
            onRetry={() =>
              ledgerResource.refetch(ledgerWorker.id).catch(() => {})
            }
            retrying={ledgerResource.loading}
          />
        ) : !ledgerWorker ? (
          <EmptyState title="No worker selected" message="Select a worker to view history." />
        ) : (
          <div className="space-y-4">
            <Card>
              <CardContent className="p-4 grid grid-cols-2 gap-3">
                <KV label="Name" value={getDisplayName(ledgerWorker)} />
                <KV label="Role" value={ledgerWorker.role || "—"} />
                <KV label="Contact" value={ledgerWorker.contact || "—"} />
                <KV label="Daily Wage" value={formatINR(ledgerWorker.daily_wage)} />
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-gray-500">Total Earned</p>
                  <p className="text-lg font-semibold">{formatINR(ledgerTotals?.total_earned)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-gray-500">Total Paid</p>
                  <p className="text-lg font-semibold">{formatINR(ledgerTotals?.total_paid)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-gray-500">Remaining</p>
                  <p className={`text-lg font-semibold ${(Number(ledgerTotals?.remaining || 0) >= 0) ? "text-green-600" : "text-red-600"}`}>
                    {formatINR(Number(ledgerTotals?.remaining || 0))}
                  </p>
                </CardContent>
              </Card>
            </div>

            {ledgerEntries.length === 0 ? (
              <EmptyState
                title="No Transaction History"
                message="No salary payments, withdrawals, or expenses found for this worker. History will appear here once transactions are recorded."
                icon={FileSpreadsheet}
              />
            ) : isDesktop ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedLedgerRows.map(
                      ({ entry: e, index, amount, desktopDelta, desktopBalance }) => {
                        const isCredit = desktopDelta >= 0;

                        return (
                          <TableRow key={index}>
                            <TableCell>
                              {e.date ? new Date(e.date).toLocaleDateString() : "—"}
                            </TableCell>
                            <TableCell>{e.entry_type || "—"}</TableCell>
                            <TableCell>{e.mode || "—"}</TableCell>
                            <TableCell
                              className={`text-right font-medium ${
                                isCredit ? "text-primary" : "text-red-700"
                              }`}
                            >
                              {formatINR(amount)}
                            </TableCell>
                            <TableCell className="text-right font-semibold">
                              {formatINR(desktopBalance)}
                            </TableCell>
                            <TableCell className="text-sm text-gray-600 dark:text-gray-400">
                              {e.remarks || (e.entry_type === "Expense" ? e.description : "—")}
                            </TableCell>
                          </TableRow>
                        );
                      }
                    )}
                  </TableBody>

                </Table>
              </div>
            ) : (
              <div className="space-y-3">
                {paginatedLedgerRows.map(({ entry: e, index, amount, mobileBalance }) => (
                  <Card key={index}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                              e.entry_type === 'Salary' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' :
                              e.entry_type === 'Payment' ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' :
                              'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200'
                            }`}>
                              {e.entry_type}
                            </span>
                            <span className="text-xs text-gray-500">
                              {e.mode || "—"}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {e.date ? new Date(e.date).toLocaleDateString() : "—"}
                          </p>
                          {(e.remarks || (e.entry_type === "Expense" && e.description)) && (
                            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                              {e.remarks || e.description}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-sm font-semibold ${
                            e.entry_type === 'Salary' ? 'text-primary' : 'text-red-700'
                          }`}>
                            {e.entry_type === 'Salary' ? '+' : '-'}{formatINR(amount)}
                          </p>
                          <p className="text-xs text-gray-500">Bal: {formatINR(mobileBalance)}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
            {ledgerEntries.length > 0 ? (
              <CollectionPagination {...ledgerPagination} label="Worker ledger entries" />
            ) : null}
          </div>
        )}
      </ResizableHistoryModal>

    </div>
  );
}