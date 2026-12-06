"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowDownLeft,
  QrCode,
  ArrowRight,
  BookOpen,
  AlertCircle,
  CheckCircle2,
  Clock,
} from "lucide-react";
import CirculationChartPanel from "@/components/dashboard/circulation-chart-panel";
import CollectionInsightsRow from "@/components/dashboard/collection-insights-row";
import { getBooks } from "@/lib/supabase/books";
import { getTransactions } from "@/lib/supabase/transactions";
import { getShelfLocationsConfig } from "@/lib/supabase/shelf-locations";
import { getActiveSchoolYear } from "@/lib/supabase/school-years";
import { getStudentCount } from "@/lib/supabase/students";
import { ensureServerNow, getServerNow } from "@/lib/server-clock";
import { getSafeCoverImageSrc } from "@/lib/book-covers";
import { getMaterialMeta, normalizeMaterialType } from "@/lib/materials";
import type {
  BookWithClassification,
  BorrowingTransactionWithDetails,
  SchoolYear,
  ShelfUnit,
} from "@/lib/types";

type TxFilter = "all" | "borrowed" | "overdue" | "returned";

function MaterialThumb({
  src,
  title,
}: {
  src?: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  const safeSrc = getSafeCoverImageSrc(src);

  if (safeSrc && !failed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={safeSrc}
        alt={`Cover of ${title}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-8 h-10 rounded object-cover border border-slate-200 bg-slate-50 shrink-0"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-8 h-10 rounded border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-400"
    >
      <BookOpen className="w-3.5 h-3.5" />
    </div>
  );
}

function isTxOverdue(tx: BorrowingTransactionWithDetails, now: Date): boolean {
  if (tx.status === "Returned") return false;
  if (tx.status === "Overdue") return true;
  if (!tx.due_date) return false;
  return new Date(tx.due_date).getTime() < now.getTime();
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatOverdueTiming(dueIso: string, now: Date): {
  label: string;
  urgent: "overdue" | "soon";
} {
  const diffMs = new Date(dueIso).getTime() - now.getTime();
  if (diffMs < 0) {
    const overdueDays = Math.max(1, Math.ceil(Math.abs(diffMs) / (1000 * 60 * 60 * 24)));
    return {
      label: `${overdueDays}d overdue`,
      urgent: "overdue",
    };
  }
  const hoursLeft = Math.ceil(diffMs / (1000 * 60 * 60));
  if (hoursLeft <= 24) {
    return {
      label: hoursLeft <= 1 ? "Due in <1h" : `Due in ${hoursLeft}h`,
      urgent: "soon",
    };
  }
  return {
    label: "Due tomorrow",
    urgent: "soon",
  };
}

export default function DashboardPage() {
  const [books, setBooks] = useState<BookWithClassification[]>([]);
  const [transactions, setTransactions] = useState<BorrowingTransactionWithDetails[]>([]);
  const [shelves, setShelves] = useState<ShelfUnit[]>([]);
  const [activeSchoolYear, setActiveSchoolYear] = useState<SchoolYear | null>(null);
  const [studentCount, setStudentCount] = useState<number>(0);
  const [serverNow, setServerNow] = useState<Date>(() => getServerNow());
  const [txFilter, setTxFilter] = useState<TxFilter>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [
          now,
          booksData,
          txData,
          shelfConfig,
          schoolYearData,
          studentsTotal,
        ] = await Promise.all([
          ensureServerNow().catch(() => getServerNow()),
          getBooks().catch(() => [] as BookWithClassification[]),
          getTransactions().catch(() => [] as BorrowingTransactionWithDetails[]),
          getShelfLocationsConfig().catch(() => ({ shelves: [] as ShelfUnit[] })),
          getActiveSchoolYear().catch(() => null),
          getStudentCount().catch(() => 0),
        ]);
        if (cancelled) return;
        setServerNow(now);
        setBooks(booksData);
        setTransactions(txData);
        setShelves(shelfConfig.shelves);
        setActiveSchoolYear(schoolYearData);
        setStudentCount(studentsTotal);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const kpis = useMemo(() => {
    const totalMaterials = books.length;
    const availableMaterials = books.filter((b) => b.status === "Available").length;
    const nonBookMaterials = books.filter(
      (b) => normalizeMaterialType(b.material_type) !== "Book"
    ).length;

    const learningResources = books.filter((b) => Boolean(b.grade_level));
    const distinctGrades = new Set(
      learningResources.map((b) => b.grade_level).filter(Boolean)
    );

    const activeLoans = transactions.filter((tx) => tx.status !== "Returned");
    const overdueLoans = activeLoans.filter((tx) => isTxOverdue(tx, serverNow));
    const dueSoonCutoff = serverNow.getTime() + 48 * 60 * 60 * 1000;
    const dueSoonLoans = activeLoans.filter((tx) => {
      if (isTxOverdue(tx, serverNow) || !tx.due_date) return false;
      const dueTs = new Date(tx.due_date).getTime();
      return dueTs >= serverNow.getTime() && dueTs <= dueSoonCutoff;
    });

    const totalReturned = transactions.filter(
      (tx) => tx.status === "Returned"
    ).length;

    const currentYear = serverNow.getFullYear();
    const currentMonth = serverNow.getMonth();
    const borrowsThisMonth = transactions.filter((tx) => {
      if (!tx.date_borrowed) return false;
      const d = new Date(tx.date_borrowed);
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    }).length;

    const watchlist = [...overdueLoans, ...dueSoonLoans].sort(
      (a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
    );

    return {
      totalMaterials,
      availableMaterials,
      nonBookMaterials,
      learningResourcesCount: learningResources.length,
      gradeLevelsCovered: distinctGrades.size,
      activeBorrowsCount: activeLoans.length,
      overdueCount: overdueLoans.length,
      dueSoonCount: dueSoonLoans.length,
      totalReturned,
      borrowsThisMonth,
      watchlist,
    };
  }, [books, transactions, serverNow]);

  const filteredRecentTransactions = useMemo(() => {
    const filtered = transactions.filter((tx) => {
      if (txFilter === "all") return true;
      const overdue = isTxOverdue(tx, serverNow);
      if (txFilter === "overdue") return overdue;
      if (txFilter === "borrowed") return tx.status !== "Returned" && !overdue;
      return tx.status === "Returned";
    });
    return filtered.slice(0, 8);
  }, [transactions, txFilter, serverNow]);

  const formattedToday = useMemo(() => {
    return serverNow.toLocaleDateString("en-US", {
      weekday: "short",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }, [serverNow]);

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      {/* Page Header & Primary Operational Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-fade-in-up stagger-1">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Library Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span>{formattedToday}</span>
            {activeSchoolYear && (
              <>
                <span aria-hidden="true">·</span>
                <span>SY {activeSchoolYear.name}</span>
              </>
            )}
            {!loading && studentCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{studentCount.toLocaleString()} registered students</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/user/transactions/borrow"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Borrow</span>
          </Link>
          <Link
            href="/user/transactions/return"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Return</span>
          </Link>
          <Link
            href="/user/scan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="w-4 h-4" />
            <span>QR Scan</span>
          </Link>
        </div>
      </div>

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 animate-fade-in-up stagger-2">
        <Link
          href="/user/books"
          className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Library Materials
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-700 transition-colors" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {loading ? "—" : kpis.totalMaterials.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums truncate">
            {loading
              ? "Loading catalog..."
              : `${kpis.availableMaterials.toLocaleString()} available · ${kpis.nonBookMaterials.toLocaleString()} non-book`}
          </p>
        </Link>

        <Link
          href="/user/transactions/borrow"
          className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Currently Borrowed
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-700 transition-colors" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {loading ? "—" : kpis.activeBorrowsCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums truncate">
            {loading
              ? "Loading circulation..."
              : `${kpis.borrowsThisMonth.toLocaleString()} this month · ${kpis.totalReturned.toLocaleString()} returned`}
          </p>
        </Link>

        <Link
          href="/user/transactions/return"
          className={`group bg-white rounded-xl border p-5 transition-colors ${
            !loading && kpis.overdueCount > 0
              ? "border-amber-300 hover:border-amber-400"
              : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-medium ${
                !loading && kpis.overdueCount > 0
                  ? "text-amber-700"
                  : "text-slate-500"
              }`}
            >
              Overdue Returns
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-700 transition-colors" />
          </div>
          <p
            className={`text-2xl sm:text-3xl font-bold tabular-nums mt-2 ${
              !loading && kpis.overdueCount > 0
                ? "text-amber-600"
                : "text-slate-900"
            }`}
          >
            {loading ? "—" : kpis.overdueCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums truncate">
            {loading
              ? "Checking due dates..."
              : kpis.dueSoonCount > 0
              ? `${kpis.dueSoonCount.toLocaleString()} more due within 48h`
              : kpis.overdueCount > 0
              ? "Action required on return desk"
              : "All active loans on schedule"}
          </p>
        </Link>

        <Link
          href="/user/learning-resources"
          className="group bg-white rounded-xl border border-slate-200 p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Learning Resources
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-700 transition-colors" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {loading ? "—" : kpis.learningResourcesCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums truncate">
            {loading
              ? "Checking grade levels..."
              : kpis.gradeLevelsCovered > 0
              ? `Across ${kpis.gradeLevelsCovered} grade ${
                  kpis.gradeLevelsCovered === 1 ? "level" : "levels"
                }`
              : "Tag materials by grade level"}
          </p>
        </Link>
      </div>

      {/* Main Focal Section: Circulation Bar Graph (8 cols) + Returns Watchlist (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch animate-fade-in-up stagger-3">
        <div className="xl:col-span-8">
          <CirculationChartPanel
            transactions={transactions}
            serverNow={serverNow}
            loading={loading}
          />
        </div>

        <section className="xl:col-span-4 bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Returns Watchlist
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {loading
                  ? "Checking due dates..."
                  : `${kpis.overdueCount} overdue · ${kpis.dueSoonCount} due within 48h`}
              </p>
            </div>
            <Link
              href="/user/transactions/return"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 mt-0.5"
            >
              <span>Return Desk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {loading ? (
              <div className="py-4 space-y-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-8 h-10 rounded bg-slate-100 animate-pulse shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-3/4 bg-slate-100 rounded animate-pulse" />
                      <div className="h-3 w-1/2 bg-slate-100 rounded animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : kpis.watchlist.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-3 py-8">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mb-2" />
                <p className="text-sm font-medium text-slate-800">
                  No overdue or urgent returns
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-[240px]">
                  {kpis.activeBorrowsCount > 0
                    ? `All ${kpis.activeBorrowsCount.toLocaleString()} active loans are within their borrowing period.`
                    : "No active borrowings need follow-up right now."}
                </p>
              </div>
            ) : (
              kpis.watchlist.slice(0, 6).map((tx) => {
                const timing = formatOverdueTiming(tx.due_date, serverNow);
                const bookTitle = tx.books?.title ?? "Untitled Material";
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center gap-3"
                  >
                    <MaterialThumb
                      src={tx.books?.cover_image_url}
                      title={bookTitle}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {bookTitle}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {tx.students?.name ?? "Unknown Student"}
                        {tx.students?.section ? ` · ${tx.students.section}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-semibold tabular-nums flex items-center justify-end gap-1 ${
                          timing.urgent === "overdue"
                            ? "text-red-600"
                            : "text-amber-600"
                        }`}
                      >
                        {timing.urgent === "overdue" ? (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{timing.label}</span>
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        Due {formatShortDate(tx.due_date)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {!loading && kpis.watchlist.length > 6 && (
            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
              <span className="tabular-nums">
                +{kpis.watchlist.length - 6} more items requiring attention
              </span>
              <Link
                href="/user/transactions/return"
                className="font-medium text-emerald-700 hover:text-emerald-800"
              >
                Review all
              </Link>
            </div>
          )}
        </section>
      </div>

      {/* 3-Column Collection & Organization Insights */}
      <div className="animate-fade-in-up stagger-4">
        <CollectionInsightsRow
          books={books}
          shelves={shelves}
          loading={loading}
        />
      </div>

      {/* Upgraded Recent Transactions Table */}
      <section className="bg-white rounded-xl border border-slate-200 animate-fade-in-up stagger-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recent Transactions
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest borrowing and return records across all library materials
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div
              role="tablist"
              aria-label="Filter recent transactions"
              className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "borrowed", label: "Active" },
                  { id: "overdue", label: "Overdue" },
                  { id: "returned", label: "Returned" },
                ] as const
              ).map((tab) => {
                const active = txFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTxFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              href="/user/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <th className="text-left px-5 py-3">Material</th>
                <th className="text-left px-4 py-3 hidden sm:table-cell">
                  Borrower
                </th>
                <th className="text-left px-4 py-3 hidden md:table-cell">
                  Borrowed
                </th>
                <th className="text-left px-4 py-3 hidden lg:table-cell">
                  Due / Returned
                </th>
                <th className="text-right px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-10 rounded bg-slate-100 animate-pulse shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-44 bg-slate-100 rounded animate-pulse" />
                          <div className="h-3 w-28 bg-slate-100 rounded animate-pulse" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 hidden sm:table-cell">
                      <div className="h-3.5 w-28 bg-slate-100 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3.5 hidden md:table-cell">
                      <div className="h-3.5 w-16 bg-slate-100 rounded animate-pulse" />
                    </td>
                    <td className="px-4 py-3.5 hidden lg:table-cell">
                      <div className="h-3.5 w-16 bg-slate-100 rounded animate-pulse" />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="h-3.5 w-16 bg-slate-100 rounded animate-pulse ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredRecentTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-slate-500 text-sm"
                  >
                    {txFilter === "all"
                      ? "No transactions recorded yet."
                      : `No ${txFilter} transactions to display.`}
                  </td>
                </tr>
              ) : (
                filteredRecentTransactions.map((tx) => {
                  const overdue = isTxOverdue(tx, serverNow);
                  const bookTitle = tx.books?.title ?? "Unknown Material";
                  const matLabel = getMaterialMeta(tx.books?.material_type).label;
                  const metaParts = [
                    matLabel,
                    tx.books?.grade_level || null,
                    tx.books?.shelf_location || null,
                  ].filter(Boolean);

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <MaterialThumb
                            src={tx.books?.cover_image_url}
                            title={bookTitle}
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-[200px] sm:max-w-[300px]">
                              {bookTitle}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[200px] sm:max-w-[300px] mt-0.5">
                              {metaParts.join(" · ")}
                            </p>
                            <p className="text-xs text-slate-400 sm:hidden mt-0.5 truncate">
                              {tx.students?.name ?? "—"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 hidden sm:table-cell">
                        <p className="text-slate-800 font-medium truncate max-w-[180px]">
                          {tx.students?.name ?? "—"}
                        </p>
                        {(tx.students?.section || tx.students?.student_number) && (
                          <p className="text-xs text-slate-400 tabular-nums truncate max-w-[180px] mt-0.5">
                            {[tx.students?.section, tx.students?.student_number]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap hidden md:table-cell">
                        {formatShortDate(tx.date_borrowed)}
                      </td>

                      <td className="px-4 py-3 tabular-nums whitespace-nowrap hidden lg:table-cell">
                        {tx.status === "Returned" ? (
                          <span className="text-slate-600">
                            Ret. {formatShortDate(tx.date_returned)}
                          </span>
                        ) : (
                          <span
                            className={
                              overdue
                                ? "text-red-600 font-medium"
                                : "text-slate-600"
                            }
                          >
                            Due {formatShortDate(tx.due_date)}
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {tx.status === "Returned" ? (
                          <span className="inline-flex items-center justify-end gap-1.5 text-xs font-medium text-slate-600">
                            <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>Returned</span>
                          </span>
                        ) : overdue ? (
                          <span className="inline-flex items-center justify-end gap-1.5 text-xs font-semibold text-red-600">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Overdue</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-end gap-1.5 text-xs font-semibold text-emerald-700">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Borrowed</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
