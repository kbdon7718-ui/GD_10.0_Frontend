import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../ui/card";

import { Button } from "../ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import { Calendar as CalendarComponent } from "../ui/calendar";

import { Calendar } from "lucide-react";
import { formatDate } from "../../utils/dateFormat";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { listFeriwalaPurchases } from "../../api/feriwala";
import { listKabadiwalaOwnerEntries } from "../../api/kabadiwala";
import { getMaalIn, listMaalIn } from "../../api/maalIn";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { useApiResource } from "../../utils/useApiResource";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import {
  CollectionPagination,
  usePaginatedItems,
} from "../ui/collection-pagination";

async function loadMaalInData(filterDate) {
  const data = await listMaalIn({ date: filterDate });
  const allItemRows = [];

  for (const entry of data.maal_in || []) {
    const detail = await getMaalIn(entry.id);
    for (const item of detail.items || []) {
      allItemRows.push({
        id: item.id,
        date: entry.date,
        material: item.material,
        weight: item.weight,
        rate: item.rate,
        amount: item.amount,
        supplier: entry.supplier_name,
        source: entry.source || "local",
      });
    }
  }

  try {
    const feriwala = await listFeriwalaPurchases();
    for (const record of feriwala.records || []) {
      for (const item of record.scraps || []) {
        allItemRows.push({
          id: `${record.id}-${item.material}`,
          date: record.date,
          material: item.material_name || item.material,
          weight: item.weight,
          rate: item.rate,
          amount: item.amount,
          supplier: record.vendor_name || "Feriwala",
          source: "feriwala",
        });
      }
    }
  } catch (_error) {
    // Preserve the owner view when this optional source is unavailable.
  }

  try {
    const kabadiwala = await listKabadiwalaOwnerEntries();
    for (const item of kabadiwala.entries || []) {
      allItemRows.push({
        id: `${item.kabadi_name || item.vendor_name}-${item.material}-${item.date}`,
        date: item.date,
        material: item.material,
        weight: item.weight,
        rate: item.rate,
        amount: item.amount,
        supplier: item.kabadi_name || item.vendor_name,
        source: "kabadiwala",
      });
    }
  } catch (_error) {
    // Preserve the owner view when this optional source is unavailable.
  }

  allItemRows.sort((a, b) => new Date(b.date) - new Date(a.date));
  return {
    rows: allItemRows,
    summary: {
      totalWeight: allItemRows.reduce((sum, item) => sum + Number(item.weight || 0), 0),
      totalAmount: allItemRows.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    },
  };
}

export default function MaalIn() {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { setRefreshHandler } = usePageRefresh();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState("all");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [filterDate, setFilterDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const maalInResource = useApiResource(() => loadMaalInData(filterDate), {
    deps: [filterDate],
  });
  const maalIn = maalInResource.data?.rows || [];
  const summary = maalInResource.data?.summary || {
    totalWeight: 0,
    totalAmount: 0,
  };

  useEffect(() => {
    setRefreshHandler(maalInResource.refetch);
    return () => setRefreshHandler(null);
  }, [maalInResource.refetch, setRefreshHandler]);

  const handleDateSelect = (date) => {
    if (date) {
      setSelectedDate(date);
      setFilterDate(date.toISOString().split("T")[0]);
    }
  };

  const normalize = (val) => String(val ?? "").toLowerCase();
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredMaalIn = maalIn.filter((m) => {
    if (!normalizedQuery) return true;

    const supplier = normalize(m.supplier);
    const source = normalize(m.source);
    const material = normalize(m.material);
    const date = normalize(m.date);

    if (searchScope === "vendor") return supplier.includes(normalizedQuery);
    if (searchScope === "type") return source.includes(normalizedQuery);
    if (searchScope === "date") return date.includes(normalizedQuery);
    if (searchScope === "material") return material.includes(normalizedQuery);

    return (
      supplier.includes(normalizedQuery) ||
      source.includes(normalizedQuery) ||
      material.includes(normalizedQuery) ||
      date.includes(normalizedQuery)
    );
  });
  const {
    paginatedItems: paginatedMaalIn,
    paginationProps: maalInPagination,
  } = usePaginatedItems(filteredMaalIn, {
    resetKey: `${filterDate}|${searchScope}|${normalizedQuery}`,
  });

  const displaySummary = normalizedQuery
    ? {
        totalWeight: filteredMaalIn.reduce(
          (s, i) => s + Number(i.weight || 0),
          0
        ),
        totalAmount: filteredMaalIn.reduce(
          (s, i) => s + Number(i.amount || 0),
          0
        ),
      }
    : summary;

  const groupedEntries = useMemo(() => {
    const byKey = new Map();

    for (const row of paginatedMaalIn) {
      const dateKey = String(row.date || "").slice(0, 10);
      const vendorName = row.supplier || "—";
      const vendorType = row.source || "—";
      const key = `${dateKey}__${vendorType}__${vendorName}`;

      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          date: row.date,
          vendorName,
          vendorType,
          items: [],
          totalWeight: 0,
          totalAmount: 0,
        });
      }

      const group = byKey.get(key);
      group.items.push(row);
      group.totalWeight += Number(row.weight || 0);
      group.totalAmount += Number(row.amount || 0);
    }

    return Array.from(byKey.values()).sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );
  }, [paginatedMaalIn]);

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {/*   <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Stock In Records
          </h2>
        } <p className="text-sm text-gray-500 dark:text-gray-400">
            Read-only view of all Stock In entries
          </p>*/}
        </div>

        {/*
          Mobile-first actions:
          - Avoid squeezing / wrapping into a horizontal-scroll row.
          - Full-width buttons on mobile, inline only on `sm+`.
        */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2 w-full sm:w-auto justify-start">
                <Calendar className="w-4 h-4" />
                {formatDate(filterDate)}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-auto p-2"
              align={isDesktop ? "end" : "center"}
              sideOffset={8}
            >
              <CalendarComponent
                mode="single"
                selected={selectedDate}
                onSelect={handleDateSelect}
                className="rounded-md"
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* SEARCH BAR */}
      <div className="mt-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            aria-label="Search Stock In records"
            type="search"
            placeholder="Search vendor / type / date / material..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 w-full sm:flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
          />

          <select
            aria-label="Search field"
            value={searchScope}
            onChange={(e) => setSearchScope(e.target.value)}
            className="h-9 w-full sm:w-auto rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="all">All</option>
            <option value="vendor">Vendor</option>
            <option value="type">Vendor Type</option>
            <option value="date">Date</option>
            <option value="material">Material</option>
          </select>

          <Button
            variant="ghost"
            onClick={() => {
              setSearchQuery("");
              setSearchScope("all");
            }}
            className="w-full sm:w-auto"
          >
            Reset
          </Button>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 gap-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Total Amount</CardTitle>
          </CardHeader>
          <CardContent className="text-green-600 font-semibold">
              ₹{Number(displaySummary.totalAmount || 0).toLocaleString()}
          </CardContent>
        </Card>
      </div>

      {/* TABLE */}
      <Card>
        <CardHeader>
          <CardTitle>Stock In Details</CardTitle>
        </CardHeader>

        <CardContent>
          {maalInResource.loading ? (
            <LoadingState label="Loading Stock In records" />
          ) : maalInResource.error ? (
            <ErrorState
              error={maalInResource.error}
              onRetry={maalInResource.refetch}
              retrying={maalInResource.loading}
            />
          ) : groupedEntries.length === 0 ? (
            <EmptyState
              title="No records found"
              message={normalizedQuery ? "No Stock In records match your search." : "No Stock In records were found for this date."}
            />
          ) : (
            <div className="space-y-3">
              {groupedEntries.map((g) => (
                <Card key={g.key} className="w-full">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 dark:text-white truncate">
                          {g.vendorName}
                        </p>
                        <p className="text-sm text-gray-500 dark:text-gray-400 capitalize truncate">
                          {g.vendorType}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                          {formatDate(g.date)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Total Amount</p>
                        <p className="text-sm font-semibold text-green-600">
                          ₹{Number(g.totalAmount || 0).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-md border overflow-hidden">
                      <div className="maal-detail-head grid grid-cols-4 gap-2 px-3 py-2 text-xs text-gray-500 dark:text-gray-400 bg-background">
                        <div className="truncate">Scrap</div>
                        <div className="text-right">Weight</div>
                        <div className="text-right">Rate</div>
                        <div className="text-right">Amount</div>
                      </div>
                      <div className="divide-y">
                        {g.items.map((m, idx) => (
                          <div key={`${m.id}-${idx}`} className="maal-detail-row grid grid-cols-4 gap-2 px-3 py-2 text-sm">
                            <div className="maal-detail-material mobile-safe-text text-gray-900 dark:text-white">{m.material}</div>
                            <div className="maal-detail-value text-right tabular-nums text-gray-900 dark:text-white" data-label="Weight">
                              {Number(m.weight || 0)}
                            </div>
                            <div className="maal-detail-value text-right tabular-nums text-gray-900 dark:text-white" data-label="Rate">
                              ₹{Number(m.rate || 0)}
                            </div>
                            <div className="maal-detail-value text-right tabular-nums font-medium text-green-600" data-label="Amount">
                              ₹{Number(m.amount || 0).toLocaleString()}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </CardContent>
                </Card>
              ))}
              <CollectionPagination
                {...maalInPagination}
                label="Stock In detail records"
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
