"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { ArrowRight } from "lucide-react";
import {
  buildMonthlyReport,
  buildYearOverallReport,
  FULL_MONTHS,
} from "@/lib/reports-period";
import {
  buildWeeklyCirculationFromTransactions,
  getWeekBounds,
} from "@/lib/supabase/dashboard";
import type { BorrowingTransactionWithDetails } from "@/lib/types";

type ChartRange = "year" | "month" | "week";

interface CirculationChartPanelProps {
  transactions: BorrowingTransactionWithDetails[];
  serverNow: Date;
  loading: boolean;
}

interface ChartPoint {
  label: string;
  tooltipTitle: string;
  borrows: number;
  returns: number;
  overdue: number;
}

export default function CirculationChartPanel({
  transactions,
  serverNow,
  loading,
}: CirculationChartPanelProps) {
  const [range, setRange] = useState<ChartRange>("year");

  const year = serverNow.getFullYear();
  const monthIndex = serverNow.getMonth();

  const computed = useMemo(() => {
    if (range === "year") {
      const report = buildYearOverallReport(transactions, year, serverNow);
      const data: ChartPoint[] = report.monthlyRows.map((m) => ({
        label: m.shortLabel,
        tooltipTitle: m.fullLabel,
        borrows: m.borrows,
        returns: m.returns,
        overdue: m.overdue,
      }));
      return {
        subtitle: `Monthly comparison across ${year}`,
        data,
        borrows: report.totalBorrows,
        returns: report.totalReturns,
        overdue: report.totalOverdue,
        peakLabel: report.peakMonth
          ? `${report.peakMonth.label.split(" ")[0]} (${report.peakMonth.totalActivity})`
          : "None yet",
      };
    }

    if (range === "month") {
      const report = buildMonthlyReport(transactions, year, monthIndex, serverNow);
      const data: ChartPoint[] = report.weeklyBreakdown.map((w) => ({
        label: w.shortLabel,
        tooltipTitle: w.fullLabel,
        borrows: w.borrows,
        returns: w.returns,
        overdue: w.overdue,
      }));
      const peakBucket = [...report.weeklyBreakdown].sort(
        (a, b) => b.totalActivity - a.totalActivity
      )[0];
      return {
        subtitle: `Weekly breakdown for ${FULL_MONTHS[monthIndex]} ${year}`,
        data,
        borrows: report.totalBorrows,
        returns: report.totalReturns,
        overdue: report.overdueCount,
        peakLabel:
          peakBucket && peakBucket.totalActivity > 0
            ? `${peakBucket.shortLabel} (${peakBucket.totalActivity})`
            : "None yet",
      };
    }

    const weekBounds = getWeekBounds(serverNow);
    const days = buildWeeklyCirculationFromTransactions(
      transactions,
      weekBounds,
      serverNow
    );
    const data: ChartPoint[] = days.map((d) => ({
      label: d.day,
      tooltipTitle: d.fullDate,
      borrows: d.borrows,
      returns: d.returns,
      overdue: d.overdueDue,
    }));
    const borrows = days.reduce((s, d) => s + d.borrows, 0);
    const returns = days.reduce((s, d) => s + d.returns, 0);
    const overdue = days.reduce((s, d) => s + d.overdueDue, 0);
    const peakDay = [...days].sort(
      (a, b) => b.borrows + b.returns - (a.borrows + a.returns)
    )[0];
    return {
      subtitle: `Current week · ${weekBounds.rangeLabel}`,
      data,
      borrows,
      returns,
      overdue,
      peakLabel:
        peakDay && peakDay.borrows + peakDay.returns > 0
          ? `${peakDay.day} (${peakDay.borrows + peakDay.returns})`
          : "None yet",
    };
  }, [range, transactions, year, monthIndex, serverNow]);

  const hasData = computed.data.some(
    (d) => d.borrows > 0 || d.returns > 0 || d.overdue > 0
  );

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Circulation Activity
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">{computed.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Circulation timeframe"
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg"
          >
            {(
              [
                { id: "year", label: "This Year" },
                { id: "month", label: "This Month" },
                { id: "week", label: "This Week" },
              ] as const
            ).map((tab) => {
              const active = range === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <Link
            href="/user/reports"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
          >
            <span>Full Reports</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Inline summary metrics separated cleanly with hairline dividers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-100">
        <div>
          <p className="text-xs text-slate-500">Borrowed</p>
          <p className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {loading ? "—" : computed.borrows.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Returned</p>
          <p className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {loading ? "—" : computed.returns.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Overdue</p>
          <p
            className={`text-lg font-semibold tabular-nums mt-0.5 ${
              computed.overdue > 0 ? "text-amber-600" : "text-slate-900"
            }`}
          >
            {loading ? "—" : computed.overdue.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Peak Period</p>
          <p className="text-sm sm:text-base font-semibold text-slate-900 tabular-nums mt-1 truncate">
            {loading ? "—" : computed.peakLabel}
          </p>
        </div>
      </div>

      {/* Bar chart area */}
      <div className="pt-4 flex-1 min-h-[250px] h-64">
        {loading ? (
          <div className="h-full flex items-end justify-between gap-2 px-2 pb-6 pt-4">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="flex-1 bg-slate-100 rounded-t animate-pulse"
                style={{ height: `${28 + ((idx * 17) % 62)}%` }}
              />
            ))}
          </div>
        ) : !hasData ? (
          <div className="h-full flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center">
            <p className="text-sm font-medium text-slate-700">
              No circulation activity recorded for this period
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Borrow or return transactions will appear here automatically.
            </p>
            <Link
              href="/user/transactions/borrow"
              className="mt-3 px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 transition-colors"
            >
              Record First Borrow
            </Link>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={computed.data} barCategoryGap="24%">
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#e2e8f0"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                width={30}
              />
              <Tooltip
                cursor={{ fill: "#f8fafc" }}
                labelFormatter={(_label, payload) => {
                  const first = payload?.[0]?.payload as ChartPoint | undefined;
                  return first?.tooltipTitle ?? String(_label ?? "");
                }}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                  fontSize: "12px",
                }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              />
              <Bar
                dataKey="borrows"
                name="Borrowed"
                fill="#059669"
                radius={[4, 4, 0, 0]}
                maxBarSize={26}
              />
              <Bar
                dataKey="returns"
                name="Returned"
                fill="#2563eb"
                radius={[4, 4, 0, 0]}
                maxBarSize={26}
              />
              <Bar
                dataKey="overdue"
                name="Overdue"
                fill="#d97706"
                radius={[4, 4, 0, 0]}
                maxBarSize={26}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
