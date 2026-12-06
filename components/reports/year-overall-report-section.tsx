"use client";

import { useState, useMemo } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CalendarRange,
  TrendingUp,
  TrendingDown,
  Users,
  Activity,
  BookOpen,
  ArrowDownLeft,
  FileSpreadsheet,
  ArrowUpRight,
  Layers,
} from "lucide-react";
import GroupedBarChartCard from "@/components/charts/grouped-bar-chart-card";
import type { YearOverallReport } from "@/lib/reports-period";
import { getMaterialMeta } from "@/lib/materials";

interface YearOverallReportSectionProps {
  report: YearOverallReport;
  availableYears: number[];
  loading: boolean;
  onSelectYear: (year: number) => void;
  onInspectMonth: (year: number, monthIndex: number) => void;
  onOpenExcelSheet: (sheetId: string) => void;
}

type ComparisonGranularity = "monthly" | "weekly";
type WeekWindowFilter = "active" | "q1" | "q2" | "q3" | "q4" | "all";

export default function YearOverallReportSection({
  report,
  availableYears,
  loading,
  onSelectYear,
  onInspectMonth,
  onOpenExcelSheet,
}: YearOverallReportSectionProps) {
  const [granularity, setGranularity] = useState<ComparisonGranularity>("monthly");
  const [weekWindow, setWeekWindow] = useState<WeekWindowFilter>("active");

  const filteredWeeklyRows = useMemo(() => {
    if (weekWindow === "q1") return report.weeklyRows.filter((w) => w.quarter === 1);
    if (weekWindow === "q2") return report.weeklyRows.filter((w) => w.quarter === 2);
    if (weekWindow === "q3") return report.weeklyRows.filter((w) => w.quarter === 3);
    if (weekWindow === "q4") return report.weeklyRows.filter((w) => w.quarter === 4);
    if (weekWindow === "active") {
      const active = report.weeklyRows.filter((w) => w.totalActivity > 0);
      return active.length > 0 ? active : report.weeklyRows.slice(0, 12);
    }
    return report.weeklyRows;
  }, [report.weeklyRows, weekWindow]);

  const minYear = availableYears[availableYears.length - 1] ?? report.year;
  const maxYear = availableYears[0] ?? report.year;

  return (
    <div className="space-y-6 animate-fade-in-up stagger-3">
      {/* Year & Granularity Control Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <CalendarRange className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Year Overall Report — {report.year}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare library borrowing, return, and circulation statistics across every month or week of {report.year}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Monthly vs Weekly Toggle */}
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setGranularity("monthly")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                granularity === "monthly"
                  ? "bg-white text-emerald-800 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              By Month (Jan–Dec)
            </button>
            <button
              type="button"
              onClick={() => setGranularity("weekly")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                granularity === "weekly"
                  ? "bg-white text-emerald-800 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              By Week (Weekly)
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => onSelectYear(report.year - 1)}
              disabled={report.year <= minYear && availableYears.length <= 1 && report.year <= 2020}
              title="Previous year"
              aria-label="Previous year"
              className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectYear(report.year + 1)}
              disabled={report.year >= maxYear}
              title="Next year"
              aria-label="Next year"
              className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <select
            aria-label="Select year for overall report"
            value={report.year}
            onChange={(e) => onSelectYear(Number(e.target.value))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenExcelSheet("year-overall")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel Sheet
          </button>
        </div>
      </div>

      {/* Annual KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 gap-4 print-avoid-break">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>Annual Borrows</span>
            <BookOpen className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {report.totalBorrows.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {report.totalOverdue} overdue or returned late in {report.year}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>Annual Returns</span>
            <ArrowDownLeft className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {report.totalReturns.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Completed check-ins across {report.activeMonthsCount} active month
            {report.activeMonthsCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>Total Activity</span>
            <Activity className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {report.totalActivity.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg {report.avgMonthlyActivity}/month &middot; {report.avgWeeklyActivity}/active week
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>{granularity === "monthly" ? "Peak Month" : "Peak Week"}</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 truncate">
            {granularity === "monthly"
              ? report.peakMonth
                ? `${report.peakMonth.label} (${report.peakMonth.totalActivity})`
                : "No Activity"
              : report.peakWeek
              ? `${report.peakWeek.label} (${report.peakWeek.totalActivity})`
              : "No Activity"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {report.uniqueStudents.toLocaleString()} unique student borrower
            {report.uniqueStudents === 1 ? "" : "s"} in {report.year}
          </p>
        </div>
      </div>

      {/* Main Comparison Bar Graph */}
      <div className="print:hidden">
        {granularity === "monthly" ? (
          <GroupedBarChartCard
            title={`Monthly Transactions & Activities Comparison (${report.year})`}
            subtitle="Bar graph comparing books/materials borrowed, returned, and total library activity for every month (Jan–Dec)"
            heightClass="h-72 sm:h-80 min-h-[288px]"
            summaryItems={[
              { label: "Total Borrowed", value: report.totalBorrows, tone: "emerald" },
              { label: "Total Returned", value: report.totalReturns, tone: "blue" },
              { label: "Total Activity", value: report.totalActivity, tone: "slate" },
              {
                label: "Peak Month",
                value: report.peakMonth
                  ? `${report.peakMonth.label.slice(0, 3)} (${report.peakMonth.totalActivity})`
                  : "None",
                tone: "amber",
              },
            ]}
            emptyMessage={`No library transactions recorded in ${report.year}.`}
            emptyHint="Select another year above to view historical monthly comparisons."
            data={report.monthlyRows}
            xAxisKey="shortLabel"
            bars={[
              { dataKey: "borrows", fill: "#047857", name: "Borrowed" },
              { dataKey: "returns", fill: "#3b82f6", name: "Returned" },
              { dataKey: "totalActivity", fill: "#64748b", name: "Total Activity" },
            ]}
            tooltipLabelFormatter={(label, payload) => {
              const full = payload?.[0]?.payload?.fullLabel;
              return typeof full === "string" ? full : label;
            }}
          />
        ) : (
          <GroupedBarChartCard
            title={`Weekly Transactions & Activities Comparison (${report.year})`}
            subtitle="Compare weekly borrowing, returns, and overdue activity across the year"
            heightClass="h-72 sm:h-80 min-h-[288px]"
            headerRight={
              <select
                aria-label="Filter weeks shown in bar graph"
                value={weekWindow}
                onChange={(e) => setWeekWindow(e.target.value as WeekWindowFilter)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              >
                <option value="active">Active Weeks ({report.activeWeeksCount})</option>
                <option value="q1">Q1 (Jan – Mar)</option>
                <option value="q2">Q2 (Apr – Jun)</option>
                <option value="q3">Q3 (Jul – Sep)</option>
                <option value="q4">Q4 (Oct – Dec)</option>
                <option value="all">All Weeks ({report.weeklyRows.length})</option>
              </select>
            }
            summaryItems={[
              { label: "Active Weeks", value: `${report.activeWeeksCount} / ${report.weeklyRows.length}`, tone: "slate" },
              { label: "Total Borrowed", value: report.totalBorrows, tone: "emerald" },
              { label: "Total Returned", value: report.totalReturns, tone: "blue" },
              {
                label: "Peak Week",
                value: report.peakWeek
                  ? `${report.peakWeek.label} (${report.peakWeek.totalActivity})`
                  : "None",
                tone: "amber",
              },
            ]}
            emptyMessage={`No weekly transactions recorded for this view in ${report.year}.`}
            emptyHint="Switch to another quarter or year above."
            data={filteredWeeklyRows}
            xAxisKey="shortLabel"
            bars={[
              { dataKey: "borrows", fill: "#047857", name: "Borrowed" },
              { dataKey: "returns", fill: "#3b82f6", name: "Returned" },
              { dataKey: "totalActivity", fill: "#64748b", name: "Total Activity" },
            ]}
            tooltipLabelFormatter={(label, payload) => {
              const full = payload?.[0]?.payload?.fullLabel;
              return typeof full === "string" ? full : label;
            }}
          />
        )}
      </div>

      {/* Detailed Month-by-Month OR Week-by-Week Comparison Table */}
      <div className="bg-white rounded-xl border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-700" />
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {granularity === "monthly"
                  ? `${report.year} Month-by-Month Statistics Comparison`
                  : `${report.year} Week-by-Week Statistics Comparison`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {granularity === "monthly"
                  ? "Side-by-side comparison of every month. Click any month to open its full Monthly Report."
                  : "Chronological comparison of weekly borrowing, returns, overdue counts, and active borrowers."}
              </p>
            </div>
          </div>
          {granularity === "weekly" && (
            <span className="text-xs font-medium text-slate-500 no-print">
              Showing {filteredWeeklyRows.length} week{filteredWeeklyRows.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          {granularity === "monthly" ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Month</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Borrowed</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Returned</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Overdue / Late</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Total Activity</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500 hidden sm:table-cell print:table-cell">
                    Borrowers
                  </th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500 hidden md:table-cell print:table-cell">
                    vs. Prev Month
                  </th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500 no-print">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                      Loading annual comparison...
                    </td>
                  </tr>
                ) : (
                  <>
                    {report.monthlyRows.map((row) => {
                      const isPeak = report.peakMonth?.monthIndex === row.monthIndex;
                      return (
                        <tr
                          key={row.monthKey}
                          className={`border-b border-slate-50 last:border-0 transition-colors ${
                            isPeak ? "bg-emerald-50/40" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 sm:px-5 py-3.5 font-medium text-slate-800">
                            <div className="flex items-center gap-2">
                              <span>{row.fullLabel}</span>
                              {isPeak && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                                  Peak
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums font-medium text-emerald-700">
                            {row.borrows}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-blue-700">
                            {row.returns}
                          </td>
                          <td
                            className={`px-4 sm:px-5 py-3.5 text-right tabular-nums ${
                              row.overdue > 0 ? "text-red-600 font-medium" : "text-slate-400"
                            }`}
                          >
                            {row.overdue}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums font-bold text-slate-900">
                            {row.totalActivity}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-slate-600 hidden sm:table-cell print:table-cell">
                            {row.uniqueStudents}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-xs hidden md:table-cell print:table-cell">
                            {row.changeDelta === null ? (
                              <span className="text-slate-400">—</span>
                            ) : row.changeDelta > 0 ? (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                                <TrendingUp className="w-3.5 h-3.5" />+{row.changeDelta}
                                {row.changePct !== null ? ` (${row.changePct > 0 ? "+" : ""}${row.changePct}%)` : ""}
                              </span>
                            ) : row.changeDelta < 0 ? (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700">
                                <TrendingDown className="w-3.5 h-3.5" />
                                {row.changeDelta}
                                {row.changePct !== null ? ` (${row.changePct}%)` : ""}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-4 sm:px-5 py-3.5 text-right no-print">
                            <button
                              type="button"
                              onClick={() => onInspectMonth(report.year, row.monthIndex)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 transition-colors"
                            >
                              View Month
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                      <td className="px-4 sm:px-5 py-3.5">{report.year} Annual Total</td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-emerald-800">
                        {report.totalBorrows}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-blue-800">
                        {report.totalReturns}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-red-700">
                        {report.totalOverdue}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums">
                        {report.totalActivity}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums hidden sm:table-cell print:table-cell">
                        {report.uniqueStudents}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right text-xs text-slate-500 hidden md:table-cell print:table-cell">
                        Avg {report.avgMonthlyActivity}/mo
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 no-print" />
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Week</th>
                  <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Date Range</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Borrowed</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Returned</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Overdue / Late</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500">Total Activity</th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500 hidden sm:table-cell print:table-cell">
                    Borrowers
                  </th>
                  <th className="text-right px-4 sm:px-5 py-3 font-semibold text-slate-500 hidden md:table-cell print:table-cell">
                    vs. Prev Week
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                      Loading weekly comparison...
                    </td>
                  </tr>
                ) : filteredWeeklyRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                      No weekly records for this period.
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredWeeklyRows.map((row) => {
                      const isPeak = report.peakWeek?.weekNumber === row.weekNumber;
                      return (
                        <tr
                          key={row.weekNumber}
                          className={`border-b border-slate-50 last:border-0 transition-colors ${
                            isPeak ? "bg-emerald-50/40" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 sm:px-5 py-3 font-medium text-slate-800 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>Week {row.weekNumber}</span>
                              {isPeak && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                                  Peak
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 sm:px-5 py-3 text-slate-600 whitespace-nowrap">
                            {row.rangeLabel}, {report.year}
                          </td>
                          <td className="px-4 sm:px-5 py-3 text-right tabular-nums font-medium text-emerald-700">
                            {row.borrows}
                          </td>
                          <td className="px-4 sm:px-5 py-3 text-right tabular-nums text-blue-700">
                            {row.returns}
                          </td>
                          <td
                            className={`px-4 sm:px-5 py-3 text-right tabular-nums ${
                              row.overdue > 0 ? "text-red-600 font-medium" : "text-slate-400"
                            }`}
                          >
                            {row.overdue}
                          </td>
                          <td className="px-4 sm:px-5 py-3 text-right tabular-nums font-bold text-slate-900">
                            {row.totalActivity}
                          </td>
                          <td className="px-4 sm:px-5 py-3 text-right tabular-nums text-slate-600 hidden sm:table-cell print:table-cell">
                            {row.uniqueStudents}
                          </td>
                          <td className="px-4 sm:px-5 py-3 text-right tabular-nums text-xs hidden md:table-cell print:table-cell">
                            {row.changeDelta === null ? (
                              <span className="text-slate-400">—</span>
                            ) : row.changeDelta > 0 ? (
                              <span className="font-semibold text-emerald-700">+{row.changeDelta}</span>
                            ) : row.changeDelta < 0 ? (
                              <span className="font-semibold text-amber-700">{row.changeDelta}</span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                      <td className="px-4 sm:px-5 py-3.5" colSpan={2}>
                        {report.year} Annual Total ({report.activeWeeksCount} active weeks)
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-emerald-800">
                        {report.totalBorrows}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-blue-800">
                        {report.totalReturns}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums text-red-700">
                        {report.totalOverdue}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums">
                        {report.totalActivity}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right tabular-nums hidden sm:table-cell print:table-cell">
                        {report.uniqueStudents}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-right text-xs text-slate-500 hidden md:table-cell print:table-cell">
                        Avg {report.avgWeeklyActivity}/wk
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Annual Material Types Summary */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 print-avoid-break">
        <div className="flex items-center gap-2 mb-3">
          <Layers className="w-4 h-4 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            {report.year} Circulation by Material Type
          </h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {report.materialBreakdown.map((item) => {
            const meta = getMaterialMeta(item.materialType);
            return (
              <div
                key={item.materialType}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
              >
                <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${meta.badgeClass}`}>
                  {meta.plural}
                </span>
                <p className="mt-2 text-lg font-bold tabular-nums text-slate-900">
                  {item.total} <span className="text-xs font-normal text-slate-500">activity</span>
                </p>
                <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                  {item.borrows} borrowed &middot; {item.returns} returned
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
