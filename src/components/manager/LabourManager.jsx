import React, { useState } from "react";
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
import { Calendar } from "lucide-react";
import {
  getLabourAttendance,
  listLabour,
  markLabourAttendance,
} from "../../api/labour";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { formatDate } from "../../utils/dateFormat";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { CollectionPagination, usePaginatedItems } from "../ui/collection-pagination";


export function LabourManager() {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const today = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(today);

  const labourResource = useApiResource(listLabour);
  const attendanceResource = useApiResource(
    () => getLabourAttendance({ date: selectedDate }),
    { deps: [selectedDate] }
  );

  const labours = (labourResource.data?.labour || []).filter(
    (labour) => labour.worker_type === "Labour"
  );
  const attendance = (attendanceResource.data?.attendance || []).reduce(
    (mapped, entry) => ({ ...mapped, [entry.labour_id]: entry.status }),
    {}
  );
  const {
    paginatedItems: paginatedLabours,
    paginationProps: labourPagination,
  } = usePaginatedItems(labours, { resetKey: selectedDate });

  const { mutate: markAttendance, loading: markingAttendance } = useApiMutation(
    markLabourAttendance,
    {
      successMessage: (_result, payload) => `Marked ${payload.status}`,
      refreshOnSuccess: false,
    }
  );

  const handleMarkAttendance = async (labourId, status) => {
    try {
      await markAttendance({
        labour_id: labourId,
        date: selectedDate,
        status,
      });
      const existing = attendanceResource.data?.attendance || [];
      attendanceResource.setData({
        attendance: [
          ...existing.filter((entry) => entry.labour_id !== labourId),
          { labour_id: labourId, date: selectedDate, status },
        ],
      });
    } catch (_error) {
      // useApiMutation surfaces the normalized server message.
    }
  };

  return (
    <div className="space-y-8">

      {/* ================================================= */}
      {/* HEADER + DATE SELECTOR */}
      {/* ================================================= */}
     <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
  <div>
    <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white mb-1">
      Labour Attendance 
    </h2>
    <p className="text-sm text-gray-500 dark:text-gray-400">
      Mark daily attendance 
    </p>
  </div>

  <div className="flex items-center gap-2">
    {/* Date Selector */}
    <input
      aria-label="Attendance date"
      type="date"
      value={selectedDate}
      onChange={(e) => setSelectedDate(e.target.value)}
      className="px-3 py-2 border rounded-md dark:bg-gray-800 text-sm"
    />

  </div>
</div>


      {/* ================================================= */}
      {/* SUMMARY CARDS */}
      {/* ================================================= */}
      <div className="labour-summary-grid grid gap-2 sm:gap-4">

        <Card className="p-3">
          <p className="text-xs text-gray-500">Total Labour</p>
          <p className="text-lg sm:text-2xl font-semibold text-blue-600">
            {labours.length}
          </p>
        </Card>

        <Card className="p-3">
          <p className="text-xs text-gray-500">Date</p>
          <p className="text-sm sm:text-lg flex items-center gap-1">
            <Calendar className="w-3 h-3 sm:w-4 sm:h-4" />
            <span className="truncate">{formatDate(selectedDate)}</span>
          </p>
        </Card>

        <Card className="p-3">
          <p className="text-xs text-gray-500">Present</p>
          <p className="text-lg sm:text-2xl font-semibold text-green-600">
            {
              Object.values(attendance).filter(
                (s) => s === "Present"
              ).length
            }
          </p>
        </Card>

      </div>

      {/* ================================================= */}
      {/* ATTENDANCE TABLE */}
      {/* ================================================= */}
      <Card>
        <CardHeader className="px-4 sm:px-6">
          <CardTitle className="text-base sm:text-lg">Attendance List</CardTitle>
        </CardHeader>

        <CardContent className="px-2 sm:px-6" aria-busy={markingAttendance}>
          {labourResource.loading || attendanceResource.loading ? (
            <LoadingState label="Loading attendance" />
          ) : labourResource.error || attendanceResource.error ? (
            <ErrorState
              error={labourResource.error || attendanceResource.error}
              onRetry={() => Promise.all([
                labourResource.refetch(),
                attendanceResource.refetch(),
              ])}
              retrying={labourResource.loading || attendanceResource.loading}
            />
          ) : labours.length === 0 ? (
            <EmptyState
              title="No workers found"
              message="Labour attendance will appear here once workers are added."
            />
          ) : isDesktop ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Daily Wage</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {labours.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center py-6 text-gray-500"
                      >
                        No workers found
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedLabours.map((labour) => (
                      <TableRow key={labour.id}>
                        <TableCell className="font-medium">
                          {labour.name}
                        </TableCell>

                        <TableCell>
                          ₹{Number(labour.daily_wage).toFixed(2)}
                        </TableCell>

                        <TableCell>
                          {attendance[labour.id] ? (
                            <span
                              className={
                                attendance[labour.id] === "Present"
                                  ? "text-green-600 font-semibold"
                                  : "text-gray-400"
                              }
                            >
                              {attendance[labour.id]}
                            </span>
                          ) : (
                            <span className="text-gray-400">Not marked</span>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              onClick={() =>
                                handleMarkAttendance(labour.id, "Present")
                              }
                            >
                              Present
                            </Button>

                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 border-red-500"
                              onClick={() =>
                                handleMarkAttendance(labour.id, "Absent")
                              }
                            >
                              Absent
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="space-y-3">
              {labours.length === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">No workers found</p>
              ) : (
                paginatedLabours.map((labour) => {
                  const status = attendance[labour.id];
                  return (
                    <Card key={labour.id} className="w-full">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 truncate">{labour.name}</p>
                            <p className="text-sm text-gray-500 truncate">₹{Number(labour.daily_wage || 0).toFixed(2)} / day</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs text-gray-500">Status</p>
                            {status ? (
                              <p className={`text-sm font-semibold ${status === "Present" ? "text-green-600" : "text-gray-400"}`}>
                                {status}
                              </p>
                            ) : (
                              <p className="text-sm text-gray-400">Not marked</p>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleMarkAttendance(labour.id, "Present")}
                          >
                            Present
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-red-600 border-red-500"
                            onClick={() => handleMarkAttendance(labour.id, "Absent")}
                          >
                            Absent
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          )}
          {!labourResource.loading && !attendanceResource.loading &&
          !labourResource.error && !attendanceResource.error && labours.length > 0 ? (
            <CollectionPagination {...labourPagination} label="Labour attendance" />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
