// ================= IMPORTS AT TOP =================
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
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  Wallet,
  Building2,
  ArrowDownCircle,
  ArrowUpCircle,
  LogOut,
  RefreshCcw,
  Truck,
  Users,
  Store,
} from "lucide-react";
import { formatINR } from "../../utils/currencyFormat";
import { useAuth } from "../../utils/authContext";
import { usePageRefresh } from "../../utils/pageRefreshContext";
import { useApiResource } from "../../utils/useApiResource";
import { getDashboardOverview } from "../../api/dashboard";
import { LoadingState } from "../ui/loading-state";
import { ErrorState } from "../ui/error-state";
import { EmptyState } from "../ui/empty-state";

function MetricCard({ title, icon: Icon, value, items, className }) {
  return (
    <Card className={`dashboard-metric-card ${className || ""}`}>
      <CardHeader className="flex flex-row items-center justify-between pb-1 sm:pb-2">
        <CardTitle className="text-sm sm:text-base">{title}</CardTitle>
        {Icon ? <Icon className="w-4 h-4 sm:w-5 sm:h-5" /> : null}
      </CardHeader>
      <CardContent className="pt-0">
        <div className="text-base sm:text-lg font-semibold">{value}</div>
        {Array.isArray(items) && items.length > 0 ? (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {items.slice(0, 3).map((it, idx) => (
              <div key={idx} className="min-w-0">
                <p className="text-[11px] text-gray-500 truncate">{it?.label || ""}</p>
                <p className="text-xs font-medium text-gray-900 dark:text-white truncate">
                  {it?.value ?? ""}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function DashboardOverview() {
  const { user, logout } = useAuth();
  const { setRefreshHandler } = usePageRefresh();
  const [lastUpdated, setLastUpdated] = useState(null);
  const [timeFilter, setTimeFilter] = useState("today");

  const { data, loading, error, refetch: fetchOverview } = useApiResource(
    async () => {
      const result = await getDashboardOverview();
      setLastUpdated(new Date());
      return result;
    }
  );

  const tfKey = timeFilter === "today" ? "today" : timeFilter === "month" ? "month" : "all_time";
  const tfLabel = timeFilter === "today" ? "Today" : timeFilter === "month" ? "This Month" : "All Time";

  useEffect(() => {
    setRefreshHandler(fetchOverview);
    return () => setRefreshHandler(null);
  }, [fetchOverview, setRefreshHandler]);

  const dashboardAnalytics = data?.analytics || data;
  const dashboardExpenseSummary = Array.isArray(dashboardAnalytics?.expense_summary)
    ? dashboardAnalytics.expense_summary
    : Array.isArray(data?.expense_summary)
      ? data.expense_summary
      : [];
  const dashboardScrapByMaterialToday = Array.isArray(dashboardAnalytics?.scrap_by_material)
    ? dashboardAnalytics.scrap_by_material
    : Array.isArray(data?.scrap_by_material)
      ? data.scrap_by_material
      : [];
  const dashboardScrapByMaterialMonth = Array.isArray(
    dashboardAnalytics?.scrap_by_material_month
  )
    ? dashboardAnalytics.scrap_by_material_month
    : [];
  const dashboardScrapByMaterialAll = Array.isArray(
    dashboardAnalytics?.scrap_by_material_all_time
  )
    ? dashboardAnalytics.scrap_by_material_all_time
    : [];
  const dashboardScrapByMaterial =
    tfKey === "today"
      ? dashboardScrapByMaterialToday
      : tfKey === "month" && dashboardScrapByMaterialMonth.length
        ? dashboardScrapByMaterialMonth
        : tfKey === "all_time" && dashboardScrapByMaterialAll.length
          ? dashboardScrapByMaterialAll
          : dashboardScrapByMaterialToday;
  const paginationResetKey = `${timeFilter}:${lastUpdated?.getTime() || ""}`;
  const {
    paginatedItems: paginatedExpenseSummary,
    paginationProps: expenseSummaryPagination,
  } = usePaginatedItems(dashboardExpenseSummary, { resetKey: paginationResetKey });
  const {
    paginatedItems: paginatedScrapByMaterial,
    paginationProps: scrapByMaterialPagination,
  } = usePaginatedItems(dashboardScrapByMaterial, { resetKey: paginationResetKey });

  return (
    <div className="space-y-6">

      {/* ================= HEADER ================= */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-emerald-600">
            Dashboard
          </h2>
          <p className="text-sm text-gray-500">
            Welcome, {user?.name}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="destructive" size="sm" onClick={logout}>
            <LogOut className="h-4 w-4 mr-1" />
            Logout
          </Button>
        </div>
      </div>

      {/* ================= DATA STATES ================= */}
      {loading && (
        <LoadingState rows={5} label="Loading dashboard" />
      )}

      {!loading && error && (
        <ErrorState
          error={error}
          title="Unable to load dashboard"
          onRetry={fetchOverview}
          retrying={loading}
        />
      )}

      {!loading && !error && !data && (
        <EmptyState
          title="No dashboard data"
          message="There is no dashboard information available yet."
        />
      )}

      {/* ================= DASHBOARD ================= */}
      {!loading && !error && data && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {['today', 'month', 'all'].map((period) => (
                <Button
                  type="button"
                  size="sm"
                  variant={timeFilter === period ? 'default' : 'outline'}
                  key={period}
                  aria-pressed={timeFilter === period}
                  onClick={() => setTimeFilter(period)}
                >
                  {period === 'today' ? 'Today' : period === 'month' ? 'This Month' : 'All Time'}
                </Button>
              ))}

              <Badge variant="outline" className="text-xs">View: {tfLabel}</Badge>
            </div>

            <div className="flex items-center gap-2">
              {lastUpdated ? (
                <span className="text-xs text-gray-500">Updated: {lastUpdated.toLocaleString()}</span>
              ) : null}
              <Button variant="outline" size="sm" onClick={fetchOverview}>
                <RefreshCcw className="h-4 w-4 mr-1" /> Refresh
              </Button>
            </div>
          </div>

          {(() => {
            const analytics = data?.analytics || data;

            const toNum = (v) => {
              const n = Number(v);
              return Number.isFinite(n) ? n : 0;
            };

            const formatCount = (v) => toNum(v).toLocaleString("en-IN");
            const formatKg = (v) =>
              `${toNum(v).toLocaleString("en-IN", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 2,
              })} kg`;

            const scrapInToday = toNum(analytics?.scrap_in?.today ?? analytics?.scrap_in?.nd);
            const scrapInMonth = toNum(analytics?.scrap_in?.month ?? analytics?.scrap_in?.mo);
            const scrapInAll = toNum(analytics?.scrap_in?.all_time);

            const scrapOutToday = toNum(analytics?.scrap_out?.today ?? analytics?.scrap_out?.nd);
            const scrapOutMonth = toNum(analytics?.scrap_out?.month ?? analytics?.scrap_out?.mo);
            const scrapOutAll = toNum(analytics?.scrap_out?.all_time);

            const expenseToday = toNum(analytics?.expenses?.today ?? analytics?.expenses?.nd);
            const expenseMonth = toNum(analytics?.expenses?.month ?? analytics?.expenses?.mo);
            const expenseAll = toNum(analytics?.expenses?.all_time);

            const cashRokadi = toNum(analytics?.cash?.rokadi);
            const bankTotal = toNum(analytics?.cash?.bank);

            const truckToday = toNum(analytics?.truck?.today);
            const truckMonth = toNum(analytics?.truck?.month);
            const truckAll = toNum(analytics?.truck?.all_time);

            const feriwalaToday = toNum(analytics?.feriwala?.today);
            const feriwalaMonth = toNum(analytics?.feriwala?.month);
            const feriwalaAll = toNum(analytics?.feriwala?.all_time);

            const kabadiwalaToday = toNum(analytics?.kabadiwala?.today);
            const kabadiwalaMonth = toNum(analytics?.kabadiwala?.month);
            const kabadiwalaAll = toNum(analytics?.kabadiwala?.all_time);

            const labourToday = toNum(analytics?.labour?.today);
            const labourMonth = toNum(analytics?.labour?.month);
            const labourAll = toNum(analytics?.labour?.all_time);

            const pickTf = (obj) => {
              if (!obj) return 0;
              if (tfKey === 'today') return toNum(obj.today ?? obj.nd);
              if (tfKey === 'month') return toNum(obj.month ?? obj.mo);
              return toNum(obj.all_time);
            };

            const scrapInTF = pickTf(analytics?.scrap_in);
            const scrapOutTF = pickTf(analytics?.scrap_out);
            const expenseTF = pickTf(analytics?.expenses);
            const truckTF = pickTf(analytics?.truck);
            const labourTF = pickTf(analytics?.labour);
            const feriwalaTF = pickTf(analytics?.feriwala);
            const kabadiwalaTF = pickTf(analytics?.kabadiwala);

            const expenseSummary = Array.isArray(analytics?.expense_summary)
              ? analytics.expense_summary
              : (Array.isArray(data?.expense_summary) ? data.expense_summary : []);

            const scrapByMaterialToday = Array.isArray(analytics?.scrap_by_material)
              ? analytics.scrap_by_material
              : (Array.isArray(data?.scrap_by_material) ? data.scrap_by_material : []);

            const scrapByMaterialMonth = Array.isArray(analytics?.scrap_by_material_month)
              ? analytics.scrap_by_material_month
              : [];

            const scrapByMaterialAll = Array.isArray(analytics?.scrap_by_material_all_time)
              ? analytics.scrap_by_material_all_time
              : [];

            const scrapBySourceToday = Array.isArray(analytics?.scrap_by_source_today)
              ? analytics.scrap_by_source_today
              : [];

            const scrapBySourceMonth = Array.isArray(analytics?.scrap_by_source_month)
              ? analytics.scrap_by_source_month
              : [];

            const scrapBySourceAll = Array.isArray(analytics?.scrap_by_source_all_time)
              ? analytics.scrap_by_source_all_time
              : [];

            const pickListTf = (todayList, monthList, allList) => {
              if (tfKey === 'today') return Array.isArray(todayList) ? todayList : [];
              if (tfKey === 'month') return Array.isArray(monthList) && monthList.length ? monthList : (Array.isArray(todayList) ? todayList : []);
              return Array.isArray(allList) && allList.length ? allList : (Array.isArray(todayList) ? todayList : []);
            };

            const scrapByMaterialTF = pickListTf(scrapByMaterialToday, scrapByMaterialMonth, scrapByMaterialAll);
            const scrapBySourceTF = pickListTf(scrapBySourceToday, scrapBySourceMonth, scrapBySourceAll);

            return (
              <>
                {/* ================= TOP METRICS ================= */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <MetricCard
                    title="Scrap In"
                    icon={ArrowDownCircle}
                    className="border-green-200"
                    value={formatKg(scrapInTF)}
                    items={[
                      { label: "Today", value: formatKg(scrapInToday) },
                      { label: "MTD", value: formatKg(scrapInMonth) },
                      { label: "All", value: formatKg(scrapInAll) },
                    ]}
                  />

                  <MetricCard
                    title="Scrap Out"
                    icon={ArrowUpCircle}
                    className="border-blue-200"
                    value={formatKg(scrapOutTF)}
                    items={[
                      { label: "Today", value: formatKg(scrapOutToday) },
                      { label: "MTD", value: formatKg(scrapOutMonth) },
                      { label: "All", value: formatKg(scrapOutAll) },
                    ]}
                  />

                  <MetricCard
                    title="Expenses"
                    icon={Wallet}
                    className="border-red-200"
                    value={formatINR(expenseTF)}
                    items={[
                      { label: "Today", value: formatINR(expenseToday) },
                      { label: "MTD", value: formatINR(expenseMonth) },
                      { label: "All", value: formatINR(expenseAll) },
                    ]}
                  />

                  <MetricCard
                    title="Cash"
                    icon={Wallet}
                    className="border-orange-200"
                    value={formatINR(cashRokadi)}
                    items={[{ label: "Cash Book", value: formatINR(cashRokadi) }]}
                  />

                  <MetricCard
                    title="Bank"
                    icon={Building2}
                    className="border-purple-200"
                    value={formatINR(bankTotal)}
                    items={[{ label: "Total", value: formatINR(bankTotal) }]}
                  />
                </div>

                {/* ================= GRAPHS ================= */}
                {(() => {
                  const expenseChartData = (expenseSummary || []).map((e) => ({
                    name: String(e.category || "—"),
                    total: toNum(e.total),
                    payments: toNum(e.payments),
                  }));

                  const scrapFlowData = [
                    { period: "Today", in: scrapInToday, out: scrapOutToday },
                    { period: "MTD", in: scrapInMonth, out: scrapOutMonth },
                    { period: "All", in: scrapInAll, out: scrapOutAll },
                  ];

                  const cashBankPie = [
                    { name: "Cash", value: cashRokadi },
                    { name: "Bank", value: bankTotal },
                  ].filter((x) => toNum(x.value) > 0);

                  const activityChartData = [
                    { name: "Truck", count: truckTF },
                    { name: "Labour", count: labourTF },
                    { name: "Feriwala", count: feriwalaTF },
                    { name: "Kabadiwala", count: kabadiwalaTF },
                  ];

                  const scrapPieData = (scrapByMaterialTF || [])
                    .map((m) => ({
                      name: String(m.material || "—"),
                      value: toNum(m.weight),
                    }))
                    .filter((x) => x.value > 0);

                  const scrapSourceData = (scrapBySourceTF || [])
                    .map((s) => ({
                      name: String(s.source || "unknown"),
                      value: toNum(s.weight),
                    }))
                    .filter((x) => x.value > 0);

                  const PIE_COLORS = [
                    "var(--chart-1)",
                    "var(--chart-2)",
                    "var(--chart-3)",
                    "var(--destructive)",
                    "var(--chart-4)",
                    "var(--success)",
                    "var(--warning)",
                    "var(--info)",
                  ];

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      <Card className="lg:col-span-2">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <CardTitle className="text-base sm:text-lg">Scrap Flow (In vs Out)</CardTitle>
                          <Badge variant="outline" className="text-xs">Today / MTD / All</Badge>
                        </CardHeader>
                        <CardContent>
                          <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={scrapFlowData} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} />
                                <Tooltip formatter={(v) => `${toNum(v).toFixed(2)} kg`} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar name="In" dataKey="in" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                                <Bar name="Out" dataKey="out" fill="var(--chart-2)" radius={[6, 6, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <CardTitle className="text-base sm:text-lg">Cash vs Bank</CardTitle>
                          <Badge variant="outline" className="text-xs">Now</Badge>
                        </CardHeader>
                        <CardContent>
                          {cashBankPie.length === 0 ? (
                            <p className="text-sm text-gray-500">No cash/bank data</p>
                          ) : (
                            <div className="h-64">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Tooltip formatter={(v) => formatINR(v)} />
                                  <Legend wrapperStyle={{ fontSize: 12 }} />
                                  <Pie
                                    data={cashBankPie}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    outerRadius={95}
                                    innerRadius={55}
                                    paddingAngle={2}
                                  >
                                    {cashBankPie.map((_, idx) => (
                                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                                    ))}
                                  </Pie>
                                </PieChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                        </CardContent>
                      </Card>

                      <Card className="lg:col-span-2">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <CardTitle className="text-base sm:text-lg">Expenses by Category</CardTitle>
                          <Badge variant="outline" className="text-xs">This Month</Badge>
                        </CardHeader>
                        <CardContent>
                          {expenseChartData.length === 0 ? (
                            <p className="text-sm text-gray-500">No expense data</p>
                          ) : (
                            <div className="h-64">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                  data={expenseChartData}
                                  margin={{ top: 8, right: 8, bottom: 18, left: 8 }}
                                >
                                  <XAxis
                                    dataKey="name"
                                    interval={0}
                                    tick={{ fontSize: 11 }}
                                    tickFormatter={(v) => String(v).slice(0, 10)}
                                  />
                                  <YAxis tick={{ fontSize: 11 }} />
                                  <Tooltip formatter={(v) => formatINR(v)} />
                                  <Legend wrapperStyle={{ fontSize: 12 }} />
                                  <Bar name="Total" dataKey="total" fill="var(--destructive)" radius={[6, 6, 0, 0]} />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <CardTitle className="text-base sm:text-lg">Activity</CardTitle>
                          <Badge variant="outline" className="text-xs">{tfLabel}</Badge>
                        </CardHeader>
                        <CardContent>
                          <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={activityChartData} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                <Tooltip />
                                <Bar name="Count" dataKey="count" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="lg:col-span-3">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <CardTitle className="text-base sm:text-lg">Scrap In by Material</CardTitle>
                          <Badge variant="outline" className="text-xs">{tfLabel}</Badge>
                        </CardHeader>
                        <CardContent>
                          {scrapPieData.length === 0 ? (
                            <p className="text-sm text-gray-500">No scrap received</p>
                          ) : (
                            <div className="dashboard-chart dashboard-chart--tall h-72">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Tooltip formatter={(v) => `${toNum(v).toFixed(2)} kg`} />
                                  <Legend wrapperStyle={{ fontSize: 12 }} />
                                  <Pie
                                    data={scrapPieData}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    outerRadius={110}
                                    innerRadius={55}
                                    paddingAngle={2}
                                  >
                                    {scrapPieData.map((_, idx) => (
                                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                                    ))}
                                  </Pie>
                                </PieChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                        </CardContent>
                      </Card>

                      <Card className="lg:col-span-3">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <CardTitle className="text-base sm:text-lg">Scrap In by Vendor Type</CardTitle>
                          <Badge variant="outline" className="text-xs">{tfLabel}</Badge>
                        </CardHeader>
                        <CardContent>
                          {scrapSourceData.length === 0 ? (
                            <p className="text-sm text-gray-500">No vendor-type data</p>
                          ) : (
                            <div className="h-64">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={scrapSourceData} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                  <YAxis tick={{ fontSize: 11 }} />
                                  <Tooltip formatter={(v) => `${toNum(v).toFixed(2)} kg`} />
                                  <Legend wrapperStyle={{ fontSize: 12 }} />
                                  <Bar name="Weight (kg)" dataKey="value" fill="var(--info)" radius={[6, 6, 0, 0]} />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <Card className="lg:col-span-2">

                    <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <CardTitle className="text-base sm:text-lg">Monthly Expense Summary</CardTitle>
                      <div className="text-xs sm:text-sm text-gray-500">
                        <span className="mr-3">Today: {formatINR(expenseToday)}</span>
                        <span>MTD: {formatINR(expenseMonth)}</span>
                      </div>
                    </CardHeader>

                    <CardContent>
                      {(!expenseSummary || expenseSummary.length === 0) ? (
                        <p className="text-sm text-gray-500">
                          No expenses recorded this month
                        </p>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Category</TableHead>
                              <TableHead className="text-right">Payments</TableHead>
                              <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {paginatedExpenseSummary.map((e) => (
                              <TableRow key={e.category}>
                                <TableCell className="font-medium">{e.category}</TableCell>
                                <TableCell className="text-right">{formatCount(e.payments)}</TableCell>
                                <TableCell className="text-right">{formatINR(toNum(e.total))}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                      {expenseSummary.length > 0 ? (
                        <CollectionPagination
                          {...expenseSummaryPagination}
                          label="Monthly expense summary"
                        />
                      ) : null}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base sm:text-lg">Activity</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <MetricCard
                          title="Truck"
                          icon={Truck}
                          className="border"
                          value={formatCount(truckTF)}
                          items={[
                            { label: "Today", value: formatCount(truckToday) },
                            { label: "MTD", value: formatCount(truckMonth) },
                            { label: "All", value: formatCount(truckAll) },
                          ]}
                        />
                        <MetricCard
                          title="Labour"
                          icon={Users}
                          className="border"
                          value={formatCount(labourTF)}
                          items={[
                            { label: "Today", value: formatCount(labourToday) },
                            { label: "MTD", value: formatCount(labourMonth) },
                            { label: "All", value: formatCount(labourAll) },
                          ]}
                        />
                        <MetricCard
                          title="Feriwala"
                          icon={Store}
                          className="border"
                          value={formatCount(feriwalaTF)}
                          items={[
                            { label: "Today", value: formatCount(feriwalaToday) },
                            { label: "MTD", value: formatCount(feriwalaMonth) },
                            { label: "All", value: formatCount(feriwalaAll) },
                          ]}
                        />
                        <MetricCard
                          title="Kabadiwala"
                          icon={Store}
                          className="border"
                          value={formatCount(kabadiwalaTF)}
                          items={[
                            { label: "Today", value: formatCount(kabadiwalaToday) },
                            { label: "MTD", value: formatCount(kabadiwalaMonth) },
                            { label: "All", value: formatCount(kabadiwalaAll) },
                          ]}
                        />
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base sm:text-lg">Scrap In by Category ({tfLabel})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {scrapByMaterialTF.length === 0 ? (
                      <p className="text-sm text-gray-500">
                        No scrap received
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Material</TableHead>
                            <TableHead className="text-right">Weight</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedScrapByMaterial.map((m) => (
                            <TableRow key={m.material}>
                              <TableCell className="font-medium">{m.material || "—"}</TableCell>
                              <TableCell className="text-right">{formatKg(m.weight)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                    {scrapByMaterialTF.length > 0 ? (
                      <CollectionPagination
                        {...scrapByMaterialPagination}
                        label="Scrap in by category"
                      />
                    ) : null}
                  </CardContent>
                </Card>

              </>

            );
          })()}
        </>

      )}
    </div>
  );
}