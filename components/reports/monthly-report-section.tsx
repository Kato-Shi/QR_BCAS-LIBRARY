"use client";

import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  ArrowDownLeft,
  Users,
  Activity,
  TrendingUp,
  TrendingDown,
  FileSpreadsheet,
  Award,
  Layers,
} from "lucide-react";
import GroupedBarChartCard from "@/components/charts/grouped-bar-chart-card";
import { FULL_MONTHS, type MonthlyReportData } from "@/lib/reports-period";
import { getMaterialMeta } from "@/lib/materials";
import { formatDateParts } from "@/lib/reports-excel";

interface MonthlyReportSectionProps {
  report: MonthlyReportData;
  availableYears: number[];
  loading: boolean;
  onSelectMonthYear: (year: number, monthIndex: number) => void;
  onShiftMonth: (delta: number) => void;
  onJumpCurrentMonth: () => void;
  isCurrentMonth: boolean;
  onOpenExcelSheet: (sheetId: string) => void;
}

function CompactDateTime({
  iso,
  emphasis,
}: {
  iso: string | null | undefined;
  emphasis?: "red" | "blue";
}) {
  const { date, time } = formatDateParts(iso);
  return (
    <div className="leading-tight whitespace-nowrap">
      <div
        className={`text-sm font-medium ${
          emphasis === "red"
            ? "text-red-700"
            : emphasis === "blue"
            ? "text-blue-700"
            : "text-slate-700"
        }`}
      >
        {date}
      </div>
      {time && <div className="text-xs text-slate-400 mt-0.5">{time}</div>}
    </div>
  );
}

export default function MonthlyReportSection({
  report,
  availableYears,
  loading,
  onSelectMonthYear,
  onShiftMonth,
  onJumpCurrentMonth,
  isCurrentMonth,
  onOpenExcelSheet,
}: MonthlyReportSectionProps) {
  const deltaUp = report.activityDelta > 0;
  const deltaDown = report.activityDelta < 0;

  return (
    <div className="space-y-6 animate-fade-in-up stagger-3">
      {/* Month & Year Control Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Monthly Report — {report.monthLabel}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated from live library borrowing, return, and material circulation records.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => onShiftMonth(-1)}
              title="Previous month"
              aria-label="Previous month"
              className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onShiftMonth(1)}
              title="Next month"
              aria-label="Next month"
              className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <select
            aria-label="Select report month"
            value={report.monthIndex}
            onChange={(e) => onSelectMonthYear(report.year, Number(e.target.value))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          >
            {FULL_MONTHS.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select report year"
            value={report.year}
            onChange={(e) => onSelectMonthYear(Number(e.target.value), report.monthIndex)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          {!isCurrentMonth && (
            <button
              type="button"
              onClick={onJumpCurrentMonth}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              This Month
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenExcelSheet("monthly")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel Sheet
          </button>
        </div>
      </div>

      {/* Monthly KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 gap-4 print-avoid-break">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>Materials Borrowed</span>
            <BookOpen className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {report.totalBorrows.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {report.activeOnTime} still out on time &middot; {report.overdueCount} overdue/late
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>Materials Returned</span>
            <ArrowDownLeft className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {report.totalReturns.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Completed check-ins during {report.monthName}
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
          <p className="mt-1 text-xs flex items-center gap-1 text-slate-500">
            {deltaUp ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                <TrendingUp className="w-3.5 h-3.5" />+{report.activityDelta}
              </span>
            ) : deltaDown ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700">
                <TrendingDown className="w-3.5 h-3.5" />
                {report.activityDelta}
              </span>
            ) : (
              <span className="font-medium text-slate-600">No change</span>
            )}
            <span>vs. previous month ({report.previousMonthActivity})</span>
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <span>Active Borrowers</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
            {report.uniqueStudents.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Busiest week: <span className="font-medium text-slate-700">{report.busiestWeekLabel}</span>
          </p>
        </div>
      </div>

      {/* Weekly Breakdown Bar Graph + Material Type Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 print:hidden">
        <div className="xl:col-span-2">
          <GroupedBarChartCard
            title={`Weekly Breakdown — ${report.monthLabel}`}
            subtitle="Borrowing vs. return transactions across each week of the selected month"
            summaryItems={[
              { label: "Borrowed", value: report.totalBorrows, tone: "emerald" },
              { label: "Returned", value: report.totalReturns, tone: "blue" },
              { label: "Overdue / Late", value: report.overdueCount, tone: "amber" },
              { label: "Busiest Week", value: report.busiestWeekLabel, tone: "slate" },
            ]}
            emptyMessage={`No transactions recorded in ${report.monthLabel}.`}
            emptyHint="Use the month or year selector above to inspect another period."
            data={report.weeklyBreakdown}
            xAxisKey="shortLabel"
            bars={[
              { dataKey: "borrows", fill: "#047857", name: "Borrowed" },
              { dataKey: "returns", fill: "#3b82f6", name: "Returned" },
              { dataKey: "overdue", fill: "#f59e0b", name: "Overdue / Late" },
            ]}
            tooltipLabelFormatter={(label, payload) => {
              const full = payload?.[0]?.payload?.fullLabel;
              return typeof full === "string" ? full : label;
            }}
          />
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-bold text-slate-900">Borrowed by Material Type</h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Distribution of checked-out library materials in {report.monthLabel}.
          </p>

          {report.materialBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
              No materials were borrowed during {report.monthLabel}.
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {report.materialBreakdown.map((item) => {
                const meta = getMaterialMeta(item.materialType);
                return (
                  <div key={item.materialType}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className={`px-2 py-0.5 rounded font-semibold ${meta.badgeClass}`}>
                        {meta.plural}
                      </span>
                      <span className="font-semibold tabular-nums text-slate-700">
                        {item.borrows} ({item.sharePct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.max(4, item.sharePct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {report.topStudents.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                <Award className="w-3.5 h-3.5 text-emerald-700" />
                Top Borrowers in {report.monthName}
              </div>
              <ul className="space-y-2">
                {report.topStudents.slice(0, 4).map((st, idx) => (
                  <li
                    key={st.studentId}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <span className="truncate text-slate-700 font-medium">
                      <span className="text-slate-400 mr-1.5">#{idx + 1}</span>
                      {st.studentName}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-emerald-700">
                      {st.borrowCount}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Print-only weekly summary table */}
      <div className="hidden print:block border border-slate-200 rounded-lg p-4 print-avoid-break">
        <h3 className="text-sm font-bold text-slate-900 mb-2">
          Weekly Activity Summary — {report.monthLabel}
        </h3>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="text-left py-1.5 font-semibold text-slate-500">Week</th>
              <th className="text-left py-1.5 font-semibold text-slate-500">Dates</th>
              <th className="text-right py-1.5 font-semibold text-slate-500">Borrowed</th>
              <th className="text-right py-1.5 font-semibold text-slate-500">Returned</th>
              <th className="text-right py-1.5 font-semibold text-slate-500">Overdue / Late</th>
              <th className="text-right py-1.5 font-semibold text-slate-500">Total Activity</th>
            </tr>
          </thead>
          <tbody>
            {report.weeklyBreakdown.map((w) => (
              <tr key={w.weekIndex} className="border-b border-slate-100 last:border-0">
                <td className="py-1.5 font-medium text-slate-800">{w.shortLabel}</td>
                <td className="py-1.5 text-slate-600">{w.rangeLabel}</td>
                <td className="py-1.5 text-right tabular-nums">{w.borrows}</td>
                <td className="py-1.5 text-right tabular-nums">{w.returns}</td>
                <td className="py-1.5 text-right tabular-nums">{w.overdue}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums">{w.totalActivity}</td>
              </tr>
            ))}
            <tr className="border-t border-slate-300 font-semibold">
              <td className="py-1.5" colSpan={2}>
                Month Total ({report.monthLabel})
              </td>
              <td className="py-1.5 text-right tabular-nums">{report.totalBorrows}</td>
              <td className="py-1.5 text-right tabular-nums">{report.totalReturns}</td>
              <td className="py-1.5 text-right tabular-nums">{report.overdueCount}</td>
              <td className="py-1.5 text-right tabular-nums">{report.totalActivity}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Monthly Transactions Ledger */}
      <div className="bg-white rounded-xl border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-5 border-b border-slate-100">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {report.monthLabel} Transactions Record
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every borrow or return activity recorded during {report.monthLabel}.
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md self-start sm:self-auto tabular-nums">
            {report.transactions.length} Record{report.transactions.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Material</th>
                <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Student</th>
                <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Activity</th>
                <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Borrowed</th>
                <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Returned / Due</th>
                <th className="text-left px-4 sm:px-5 py-3 font-semibold text-slate-500">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    Loading monthly records...
                  </td>
                </tr>
              ) : report.transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                    No library transactions were recorded in {report.monthLabel}.
                  </td>
                </tr>
              ) : (
                report.transactions.map((tx) => {
                  const matMeta = getMaterialMeta(tx.materialType);
                  return (
                    <tr
                      key={tx.id}
                      className="border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 sm:px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-800">{tx.bookTitle}</span>
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${matMeta.badgeClass}`}
                          >
                            {matMeta.label}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {tx.category} &middot; #{tx.accessionNumber}
                        </div>
                      </td>
                      <td className="px-4 sm:px-5 py-3.5">
                        <div className="font-medium text-slate-800">{tx.studentName}</div>
                        <div className="text-xs text-slate-500">
                          {tx.studentNumber !== "—" ? `${tx.studentNumber} · ` : ""}
                          {tx.studentSection}
                        </div>
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {tx.activityType}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5">
                        <CompactDateTime iso={tx.dateBorrowed} />
                      </td>
                      <td className="px-4 sm:px-5 py-3.5">
                        {tx.dateReturned ? (
                          <CompactDateTime iso={tx.dateReturned} emphasis="blue" />
                        ) : (
                          <CompactDateTime
                            iso={tx.dueDate}
                            emphasis={tx.statusLabel === "Overdue" ? "red" : undefined}
                          />
                        )}
                      </td>
                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${
                            tx.statusLabel === "Overdue"
                              ? "bg-red-100 text-red-700"
                              : tx.statusLabel === "Returned Late"
                              ? "bg-amber-100 text-amber-800"
                              : tx.statusLabel === "Returned"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {tx.statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
