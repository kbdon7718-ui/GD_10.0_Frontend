import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { FileDown } from "lucide-react";
import { formatDate } from "../../utils/dateFormat";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { ResizableHistoryModal } from "./ResizableHistoryModal";
import { getKabadiwalaLedger, listKabadiwalaBalances } from "../../api/kabadiwala";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { useApiResource } from "../../utils/useApiResource";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import {
  CollectionPagination,
  usePaginatedItems,
} from "../ui/collection-pagination";

export function KabadiwalaSection() {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { setRefreshHandler } = usePageRefresh();
  const balancesResource = useApiResource(() =>
    listKabadiwalaBalances({ date: new Date().toISOString().split("T")[0] })
  );
  const ledgerResource = useApiResource(
    (vendorId) => getKabadiwalaLedger({ vendor_id: vendorId }),
    { immediate: false }
  );

  const balances = balancesResource.data?.balances || [];
  const ledger = ledgerResource.data?.ledger || [];
  const outstanding = ledgerResource.data?.outstanding || 0;

  const [search, setSearch] = useState("");
  const [activeVendor, setActiveVendor] = useState(null);

  const loadLedger = (vendor) => {
    setActiveVendor(vendor);
    ledgerResource.refetch(vendor.vendor_id).catch(() => {});
  };

  useEffect(() => {
    setRefreshHandler(balancesResource.refetch);
    return () => setRefreshHandler(null);
  }, [balancesResource.refetch, setRefreshHandler]);

  /* ================= SEARCH ================= */
  const filteredVendors = useMemo(() => {
    return balances.filter((b) =>
      (b.vendor_name || "").toLowerCase().includes(search.toLowerCase())
    );
  }, [balances, search]);
  const {
    paginatedItems: paginatedVendors,
    paginationProps: vendorsPagination,
  } = usePaginatedItems(filteredVendors, { resetKey: search });
  const {
    paginatedItems: paginatedLedger,
    paginationProps: ledgerPagination,
  } = usePaginatedItems(ledger, { resetKey: activeVendor?.vendor_id });

  /* ================= EXPORT CSV ================= */
  const exportCSV = () => {
    if (!ledger.length || !activeVendor) return;

    const rows = [
      ["Date", "Type", "Description", "Amount", "Balance"],
      ...ledger.map((l) => [
        formatDate(l.date),
        l.type,
        l.description.replace(/\n/g, " | "),
        l.amount,
        l.balance,
      ]),
    ];

    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeVendor.vendor_name}_kabadiwala_ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
         {/*} <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Kabadiwala Ledger
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Outstanding & transaction history
          </p>*/}
        </div>

      </div>

      {/* SEARCH */}
      <Input
        placeholder="Search kabadiwala..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full sm:max-w-sm"
      />

      {/* VENDORS */}
      {balancesResource.loading ? (
        <LoadingState label="Loading kabadiwala balances" />
      ) : balancesResource.error ? (
        <ErrorState
          error={balancesResource.error}
          onRetry={balancesResource.refetch}
          retrying={balancesResource.loading}
        />
      ) : filteredVendors.length === 0 ? (
        <EmptyState
          title="No kabadiwala records"
          message={search ? "No kabadiwala matches your search." : "No kabadiwala balances found."}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {paginatedVendors.map((v) => (
            <Card key={v.vendor_id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="text-base truncate">{v.vendor_name}</CardTitle>
                  </div>
                  <p
                    className={`text-lg font-semibold shrink-0 ${
                      v.balance > 0
                        ? "text-green-600"
                        : v.balance < 0
                        ? "text-red-600"
                        : ""
                    }`}
                  >
                    ₹{Number(v.balance).toLocaleString()}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="pt-0">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => loadLedger(v)}
                >
                  View History
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {!balancesResource.loading &&
        !balancesResource.error &&
        filteredVendors.length > 0 && (
          <CollectionPagination
            {...vendorsPagination}
            label="Kabadiwala balances"
          />
        )}

      <ResizableHistoryModal
        isOpen={!!activeVendor}
        onClose={() => setActiveVendor(null)}
        title={activeVendor ? `Ledger — ${activeVendor.vendor_name}` : "Ledger"}
        defaultWidth={1000}
        defaultHeight={650}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0" />
            <Button
              size="sm"
              variant="outline"
              onClick={exportCSV}
              disabled={!ledger.length || !activeVendor}
            >
              <FileDown className="w-4 h-4 mr-2" /> Export
            </Button>
          </div>

          {ledgerResource.loading ? (
            <LoadingState variant="spinner" label="Loading kabadiwala ledger" />
          ) : ledgerResource.error ? (
            <ErrorState
              error={ledgerResource.error}
              onRetry={() =>
                ledgerResource.refetch(activeVendor.vendor_id).catch(() => {})
              }
              retrying={ledgerResource.loading}
            />
          ) : ledger.length === 0 ? (
            <EmptyState title="No transactions" message="No ledger transactions were found." />
          ) : isDesktop ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {paginatedLedger.map((l, i) => (
                  <TableRow key={i}>
                    <TableCell>{formatDate(l.date)}</TableCell>
                    <TableCell>
                      {l.type === "purchase" ? "Purchase" : "Payment"}
                    </TableCell>
                    <TableCell>
                      <pre className="whitespace-pre-wrap text-sm">
                        {l.description}
                      </pre>
                    </TableCell>
                    <TableCell className="text-right">
                      ₹{Number(l.amount).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      ₹{Number(l.balance).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="space-y-3">
              {paginatedLedger.map((l, i) => (
                <Card key={i} className="border">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="text-base">
                          {formatDate(l.date)}
                        </CardTitle>
                        <CardDescription className="text-sm">
                          {l.type === "purchase" ? "Purchase" : "Payment"}
                        </CardDescription>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-semibold">
                          ₹{Number(l.amount).toLocaleString()}
                        </div>
                        <div className="text-xs text-gray-500">
                          Bal: ₹{Number(l.balance).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="text-sm text-gray-700 break-words">
                      {l.description || "—"}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          {!ledgerResource.loading &&
            !ledgerResource.error &&
            ledger.length > 0 && (
              <CollectionPagination
                {...ledgerPagination}
                label="Kabadiwala ledger history"
              />
            )}

          <div className="pt-2 text-right font-semibold">
            Final Outstanding: ₹{Number(outstanding).toLocaleString()}
          </div>
        </div>
      </ResizableHistoryModal>
    </div>
  );
}

export default KabadiwalaSection;
