import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
} from "../ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Button } from "../ui/button";
import { Calendar } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import { Calendar as CalendarComponent } from "../ui/calendar";
import { formatDate } from "../../utils/dateFormat";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import { useApiResource } from "../../utils/useApiResource";
import { LoadingState } from "../ui/loading-state";
import { ErrorState } from "../ui/error-state";
import { EmptyState } from "../ui/empty-state";
import { listTrucks } from "../../api/truck";

export default function TruckDriver() {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { setRefreshHandler } = usePageRefresh();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [filterDate, setFilterDate] = useState(
    new Date().toISOString().split("T")[0]
  );

  const {
    data: truckResult,
    loading,
    error,
    refetch: fetchTruckRecords,
  } = useApiResource(listTrucks, { deps: [filterDate] });

  const records = useMemo(
    () =>
      (truckResult?.trucks || []).filter(
        (record) => formatDate(record.date) === formatDate(filterDate)
      ),
    [truckResult, filterDate]
  );

  const summary = useMemo(
    () => ({
      totalFuel: records.reduce((sum, record) => sum + Number(record.fuel_cost || 0), 0),
      totalMisc: records.reduce((sum, record) => sum + Number(record.miscellaneous || 0), 0),
      totalPaid: records.reduce((sum, record) => sum + Number(record.amount_paid || 0), 0),
      totalReturn: records.reduce((sum, record) => sum + Number(record.return_amount || 0), 0),
    }),
    [records]
  );

  useEffect(() => {
    const refreshTrucks = () => fetchTruckRecords().catch(() => {});
    setRefreshHandler(refreshTrucks);
    return () => setRefreshHandler(null);
  }, [fetchTruckRecords, setRefreshHandler]);

  const handleDateSelect = (date) => {
    if (!date) return;
    setSelectedDate(date);
    setFilterDate(date.toISOString().split("T")[0]);
  };

  if (loading) {
    return <LoadingState label="Loading truck records" />;
  }
  if (error) {
    return <ErrorState error={error} onRetry={fetchTruckRecords} retrying={loading} />;
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white mb-1">
            Truck Driver Records
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Read-only truck details
          </p>
        </div>

        <div className="flex gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <Calendar className="w-4 h-4" />
                <span className="hidden sm:inline">{formatDate(filterDate)}</span>
                <span className="sm:hidden">{formatDate(filterDate).slice(0, 5)}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <CalendarComponent
                mode="single"
                selected={selectedDate}
                onSelect={handleDateSelect}
              />
            </PopoverContent>
          </Popover>

        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <p className="text-xs text-gray-500">Total Paid</p>
          <p className="text-lg font-bold text-green-600">
            ₹{summary.totalPaid.toLocaleString()}
          </p>
        </Card>

        <Card className="p-3">
          <p className="text-xs text-gray-500">Fuel Cost</p>
          <p className="text-lg font-bold text-blue-600">
            ₹{summary.totalFuel.toLocaleString()}
          </p>
        </Card>

        <Card className="p-3">
          <p className="text-xs text-gray-500">Miscellaneous</p>
          <p className="text-lg font-bold text-yellow-600">
            ₹{summary.totalMisc.toLocaleString()}
          </p>
        </Card>

        <Card className="p-3">
          <p className="text-xs text-gray-500">Total Return</p>
          <p className="text-lg font-bold text-red-600">
            ₹{summary.totalReturn.toLocaleString()}
          </p>
        </Card>
      </div>
      {/* TABLE */}
      <Card>
        <CardHeader className="px-4 sm:px-6">
          <CardTitle className="text-base sm:text-lg">Truck Driver Entries</CardTitle>
          <CardDescription className="text-xs sm:text-sm">Owner cannot edit or delete</CardDescription>
        </CardHeader>

        <CardContent className="px-2 sm:px-6">
          {records.length === 0 ? (
            <EmptyState
              title="No truck records"
              message="No records were found for the selected date."
            />
          ) : isDesktop ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Driver</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Trip</TableHead>
                    <TableHead>Fuel (₹)</TableHead>
                    <TableHead>Misc (₹)</TableHead>
                    <TableHead>Paid (₹)</TableHead>
                    <TableHead>Return (₹)</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {records.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="p-0">
                        <EmptyState
                          title="No truck records"
                          message="No records were found for the selected date."
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    records.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{formatDate(r.date)}</TableCell>
                        <TableCell>{r.driver_name}</TableCell>
                        <TableCell>{r.vehicle_number}</TableCell>
                        <TableCell>{r.trip_details}</TableCell>
                        <TableCell>₹{r.fuel_cost}</TableCell>
                        <TableCell>₹{r.miscellaneous}</TableCell>
                        <TableCell className="text-green-600">
                          ₹{r.amount_paid}
                        </TableCell>
                        <TableCell className="text-blue-600 font-bold">
                          ₹{r.return_amount}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="space-y-3">
              {records.length === 0 ? (
                <EmptyState
                  title="No truck records"
                  message="No records were found for the selected date."
                />
              ) : (
                records.map((r) => (
                  <Card key={r.id} className="w-full">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 dark:text-white truncate">{r.driver_name || "—"}</p>
                          <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{formatDate(r.date)}{r.vehicle_number ? ` • ${r.vehicle_number}` : ""}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Paid</p>
                          <p className="text-sm font-semibold text-green-600">₹{Number(r.amount_paid || 0).toLocaleString()}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Fuel</p>
                          <p className="text-sm text-gray-900 dark:text-white truncate">₹{Number(r.fuel_cost || 0).toLocaleString()}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Misc</p>
                          <p className="text-sm text-gray-900 dark:text-white truncate">₹{Number(r.miscellaneous || 0).toLocaleString()}</p>
                        </div>
                        <div className="min-w-0 col-span-2">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Trip</p>
                          <p className="text-sm text-gray-900 dark:text-white">{r.trip_details || "—"}</p>
                        </div>
                        <div className="min-w-0 col-span-2">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Return</p>
                          <p className="text-sm font-semibold text-blue-600">₹{Number(r.return_amount || 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
