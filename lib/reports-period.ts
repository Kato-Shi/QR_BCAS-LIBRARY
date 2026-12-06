import type { BorrowingTransactionWithDetails } from "@/lib/types";
import {
  LIBRARY_MATERIAL_TYPES,
  normalizeMaterialType,
  type LibraryMaterialType,
} from "@/lib/materials";
import { toLocalDateKey } from "@/lib/supabase/dashboard";

export const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export interface MonthlyComparisonRow {
  monthIndex: number;
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  borrows: number;
  returns: number;
  overdue: number;
  totalActivity: number;
  uniqueStudents: number;
  changeDelta: number | null;
  changePct: number | null;
}

export interface WeeklyComparisonRow {
  weekNumber: number;
  quarter: 1 | 2 | 3 | 4;
  shortLabel: string;
  rangeLabel: string;
  fullLabel: string;
  isoStart: string;
  isoEnd: string;
  borrows: number;
  returns: number;
  overdue: number;
  totalActivity: number;
  uniqueStudents: number;
  changeDelta: number | null;
}

export interface YearMaterialBreakdownRow {
  materialType: LibraryMaterialType;
  borrows: number;
  returns: number;
  total: number;
}

export interface YearOverallReport {
  year: number;
  monthlyRows: MonthlyComparisonRow[];
  weeklyRows: WeeklyComparisonRow[];
  totalBorrows: number;
  totalReturns: number;
  totalOverdue: number;
  totalActivity: number;
  uniqueStudents: number;
  avgMonthlyActivity: number;
  avgWeeklyActivity: number;
  activeMonthsCount: number;
  activeWeeksCount: number;
  peakMonth: {
    monthIndex: number;
    label: string;
    totalActivity: number;
    borrows: number;
    returns: number;
  } | null;
  peakWeek: {
    weekNumber: number;
    label: string;
    rangeLabel: string;
    totalActivity: number;
    borrows: number;
    returns: number;
  } | null;
  materialBreakdown: YearMaterialBreakdownRow[];
}

export interface MonthlyReportWeekBucket {
  weekIndex: number;
  shortLabel: string;
  rangeLabel: string;
  fullLabel: string;
  borrows: number;
  returns: number;
  overdue: number;
  totalActivity: number;
}

export interface MonthlyTransactionRow {
  id: string;
  bookTitle: string;
  bookAuthor: string;
  accessionNumber: string;
  materialType: LibraryMaterialType;
  category: string;
  studentName: string;
  studentNumber: string;
  studentSection: string;
  dateBorrowed: string;
  dueDate: string;
  dateReturned: string | null;
  statusLabel: "Borrowed (On Time)" | "Overdue" | "Returned" | "Returned Late";
  activityType: "Borrowed" | "Returned" | "Borrowed & Returned";
  handledBy: string;
}

export interface MonthlyReportData {
  year: number;
  monthIndex: number;
  monthName: string;
  monthLabel: string;
  monthKey: string;
  totalBorrows: number;
  totalReturns: number;
  activeOnTime: number;
  overdueCount: number;
  totalActivity: number;
  uniqueStudents: number;
  previousMonthActivity: number;
  activityDelta: number;
  busiestWeekLabel: string;
  weeklyBreakdown: MonthlyReportWeekBucket[];
  materialBreakdown: Array<{
    materialType: LibraryMaterialType;
    borrows: number;
    sharePct: number;
  }>;
  classificationBreakdown: Array<{
    classification: string;
    borrows: number;
    returns: number;
  }>;
  topStudents: Array<{
    studentId: string;
    studentName: string;
    studentNumber: string;
    studentSection: string;
    borrowCount: number;
  }>;
  topTitles: Array<{
    bookId: string;
    title: string;
    author: string;
    materialType: LibraryMaterialType;
    classification: string;
    borrowCount: number;
  }>;
  transactions: MonthlyTransactionRow[];
}

function isValidDate(d: Date): boolean {
  return !Number.isNaN(d.getTime());
}

function isLateOrOverdue(
  tx: BorrowingTransactionWithDetails,
  referenceNow: Date
): boolean {
  const due = new Date(tx.due_date);
  if (!isValidDate(due)) return tx.status === "Overdue";
  if (tx.date_returned) {
    const ret = new Date(tx.date_returned);
    return isValidDate(ret) && ret.getTime() > due.getTime();
  }
  return tx.status === "Overdue" || due.getTime() < referenceNow.getTime();
}

export function getAvailableReportYears(
  transactions: BorrowingTransactionWithDetails[],
  referenceNow: Date
): number[] {
  const years = new Set<number>([referenceNow.getFullYear()]);
  for (const tx of transactions) {
    if (tx.date_borrowed) {
      const b = new Date(tx.date_borrowed);
      if (isValidDate(b)) years.add(b.getFullYear());
    }
    if (tx.date_returned) {
      const r = new Date(tx.date_returned);
      if (isValidDate(r)) years.add(r.getFullYear());
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Generates an overall annual report comparing every month (Jan–Dec) and every week
 * of `year` based on live borrowing & return records.
 */
export function buildYearOverallReport(
  transactions: BorrowingTransactionWithDetails[],
  year: number,
  referenceNow: Date
): YearOverallReport {
  const monthStudentSets = Array.from({ length: 12 }, () => new Set<string>());
  const yearStudents = new Set<string>();

  const monthlyRows: MonthlyComparisonRow[] = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    monthKey: `${year}-${String(idx + 1).padStart(2, "0")}`,
    shortLabel: SHORT_MONTHS[idx],
    fullLabel: `${FULL_MONTHS[idx]} ${year}`,
    borrows: 0,
    returns: 0,
    overdue: 0,
    totalActivity: 0,
    uniqueStudents: 0,
    changeDelta: null,
    changePct: null,
  }));

  // Build Monday–Sunday calendar weeks clipped to [Jan 1, Dec 31] of `year`
  const yearStart = new Date(year, 0, 1, 0, 0, 0, 0);
  const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);
  const weeklyRows: WeeklyComparisonRow[] = [];
  const weekStudentSets: Set<string>[] = [];
  const weekByDateKey = new Map<string, number>();

  let cursor = new Date(yearStart);
  let weekNumber = 1;
  while (cursor <= yearEnd) {
    const start = new Date(cursor);
    const dayOfWeek = start.getDay(); // Sun=0..Sat=6
    const daysToSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
    const end = new Date(start);
    end.setDate(start.getDate() + daysToSunday);
    if (end > yearEnd) {
      end.setTime(yearEnd.getTime());
    }
    end.setHours(23, 59, 59, 999);

    const sameMonth = start.getMonth() === end.getMonth();
    const rangeLabel = sameMonth
      ? `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}–${end.getDate()}`
      : `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${SHORT_MONTHS[end.getMonth()]} ${end.getDate()}`;

    const quarter = (Math.floor(start.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;
    const idx = weeklyRows.length;

    weeklyRows.push({
      weekNumber,
      quarter,
      shortLabel: `W${weekNumber}`,
      rangeLabel,
      fullLabel: `Week ${weekNumber} (${rangeLabel}, ${year})`,
      isoStart: toLocalDateKey(start),
      isoEnd: toLocalDateKey(end),
      borrows: 0,
      returns: 0,
      overdue: 0,
      totalActivity: 0,
      uniqueStudents: 0,
      changeDelta: null,
    });
    weekStudentSets.push(new Set<string>());

    const dayCursor = new Date(start);
    dayCursor.setHours(0, 0, 0, 0);
    while (dayCursor <= end) {
      weekByDateKey.set(toLocalDateKey(dayCursor), idx);
      dayCursor.setDate(dayCursor.getDate() + 1);
    }

    cursor = new Date(end);
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(0, 0, 0, 0);
    weekNumber++;
  }

  const materialMap = new Map<LibraryMaterialType, YearMaterialBreakdownRow>();
  for (const type of LIBRARY_MATERIAL_TYPES) {
    materialMap.set(type, { materialType: type, borrows: 0, returns: 0, total: 0 });
  }

  for (const tx of transactions) {
    const mType = normalizeMaterialType(tx.books?.material_type);
    const matEntry = materialMap.get(mType)!;
    const txLateOrOverdue = isLateOrOverdue(tx, referenceNow);

    if (tx.date_borrowed) {
      const bDate = new Date(tx.date_borrowed);
      if (isValidDate(bDate) && bDate.getFullYear() === year) {
        const mIdx = bDate.getMonth();
        monthlyRows[mIdx].borrows += 1;
        if (txLateOrOverdue) {
          monthlyRows[mIdx].overdue += 1;
        }
        if (tx.student_id) {
          monthStudentSets[mIdx].add(tx.student_id);
          yearStudents.add(tx.student_id);
        }

        const wIdx = weekByDateKey.get(toLocalDateKey(bDate));
        if (wIdx !== undefined) {
          weeklyRows[wIdx].borrows += 1;
          if (txLateOrOverdue) {
            weeklyRows[wIdx].overdue += 1;
          }
          if (tx.student_id) {
            weekStudentSets[wIdx].add(tx.student_id);
          }
        }

        matEntry.borrows += 1;
        matEntry.total += 1;
      }
    }

    if (tx.date_returned) {
      const rDate = new Date(tx.date_returned);
      if (isValidDate(rDate) && rDate.getFullYear() === year) {
        const mIdx = rDate.getMonth();
        monthlyRows[mIdx].returns += 1;
        if (tx.student_id) {
          monthStudentSets[mIdx].add(tx.student_id);
          yearStudents.add(tx.student_id);
        }

        const wIdx = weekByDateKey.get(toLocalDateKey(rDate));
        if (wIdx !== undefined) {
          weeklyRows[wIdx].returns += 1;
          if (tx.student_id) {
            weekStudentSets[wIdx].add(tx.student_id);
          }
        }

        matEntry.returns += 1;
        matEntry.total += 1;
      }
    }
  }

  // Finalize monthly totals & month-over-month deltas
  let totalBorrows = 0;
  let totalReturns = 0;
  let totalOverdue = 0;
  let activeMonthsCount = 0;
  let peakMonth: YearOverallReport["peakMonth"] = null;

  for (let i = 0; i < monthlyRows.length; i++) {
    const row = monthlyRows[i];
    row.totalActivity = row.borrows + row.returns;
    row.uniqueStudents = monthStudentSets[i].size;
    totalBorrows += row.borrows;
    totalReturns += row.returns;
    totalOverdue += row.overdue;
    if (row.totalActivity > 0) activeMonthsCount++;

    if (i > 0) {
      const prev = monthlyRows[i - 1].totalActivity;
      row.changeDelta = row.totalActivity - prev;
      row.changePct =
        prev > 0 ? Math.round(((row.totalActivity - prev) / prev) * 100) : null;
    }

    if (row.totalActivity > 0 && (!peakMonth || row.totalActivity > peakMonth.totalActivity)) {
      peakMonth = {
        monthIndex: row.monthIndex,
        label: FULL_MONTHS[row.monthIndex],
        totalActivity: row.totalActivity,
        borrows: row.borrows,
        returns: row.returns,
      };
    }
  }

  // Finalize weekly totals & week-over-week deltas
  let activeWeeksCount = 0;
  let peakWeek: YearOverallReport["peakWeek"] = null;

  for (let i = 0; i < weeklyRows.length; i++) {
    const row = weeklyRows[i];
    row.totalActivity = row.borrows + row.returns;
    row.uniqueStudents = weekStudentSets[i].size;
    if (row.totalActivity > 0) activeWeeksCount++;

    if (i > 0) {
      row.changeDelta = row.totalActivity - weeklyRows[i - 1].totalActivity;
    }

    if (row.totalActivity > 0 && (!peakWeek || row.totalActivity > peakWeek.totalActivity)) {
      peakWeek = {
        weekNumber: row.weekNumber,
        label: `Week ${row.weekNumber}`,
        rangeLabel: row.rangeLabel,
        totalActivity: row.totalActivity,
        borrows: row.borrows,
        returns: row.returns,
      };
    }
  }

  const totalActivity = totalBorrows + totalReturns;
  const elapsedMonths =
    year === referenceNow.getFullYear()
      ? Math.max(1, referenceNow.getMonth() + 1)
      : 12;
  const avgMonthlyActivity = Math.round((totalActivity / elapsedMonths) * 10) / 10;
  const avgWeeklyActivity =
    activeWeeksCount > 0
      ? Math.round((totalActivity / activeWeeksCount) * 10) / 10
      : 0;

  const materialBreakdown = Array.from(materialMap.values()).filter(
    (m) => m.total > 0 || m.materialType === "Book"
  );

  return {
    year,
    monthlyRows,
    weeklyRows,
    totalBorrows,
    totalReturns,
    totalOverdue,
    totalActivity,
    uniqueStudents: yearStudents.size,
    avgMonthlyActivity,
    avgWeeklyActivity,
    activeMonthsCount,
    activeWeeksCount,
    peakMonth,
    peakWeek,
    materialBreakdown,
  };
}

/**
 * Generates a detailed Monthly Report for a specific calendar month & year,
 * including week-by-week activity bars, material-type breakdown, top readers,
 * top titles, and the complete monthly transactions ledger.
 */
export function buildMonthlyReport(
  transactions: BorrowingTransactionWithDetails[],
  year: number,
  monthIndex: number,
  referenceNow: Date
): MonthlyReportData {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const shortMonth = SHORT_MONTHS[monthIndex];
  const monthName = FULL_MONTHS[monthIndex];
  const monthLabel = `${monthName} ${year}`;
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;

  // Previous month coordinates for comparison delta
  const prevDate = new Date(year, monthIndex - 1, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonthIndex = prevDate.getMonth();

  // Build 4 or 5 calendar-day buckets (Days 1–7, 8–14, 15–21, 22–28, 29–end)
  const weekRanges: Array<[number, number]> = [
    [1, Math.min(7, daysInMonth)],
    [8, Math.min(14, daysInMonth)],
    [15, Math.min(21, daysInMonth)],
    [22, Math.min(28, daysInMonth)],
  ];
  if (daysInMonth > 28) {
    weekRanges.push([29, daysInMonth]);
  }

  const weeklyBreakdown: MonthlyReportWeekBucket[] = weekRanges.map(([s, e], i) => {
    const rangeLabel = s === e ? `${shortMonth} ${s}` : `${shortMonth} ${s}–${e}`;
    return {
      weekIndex: i + 1,
      shortLabel: `Week ${i + 1}`,
      rangeLabel,
      fullLabel: `Week ${i + 1} (${rangeLabel}, ${year})`,
      borrows: 0,
      returns: 0,
      overdue: 0,
      totalActivity: 0,
    };
  });

  const getWeekBucketIndex = (dayOfMonth: number) =>
    Math.min(weeklyBreakdown.length - 1, Math.floor((dayOfMonth - 1) / 7));

  let totalBorrows = 0;
  let totalReturns = 0;
  let activeOnTime = 0;
  let overdueCount = 0;
  let previousMonthActivity = 0;

  const studentSet = new Set<string>();
  const materialCounts = new Map<LibraryMaterialType, number>();
  const classificationMap = new Map<string, { borrows: number; returns: number }>();
  const topStudentMap = new Map<
    string,
    {
      studentId: string;
      studentName: string;
      studentNumber: string;
      studentSection: string;
      borrowCount: number;
    }
  >();
  const topTitleMap = new Map<
    string,
    {
      bookId: string;
      title: string;
      author: string;
      materialType: LibraryMaterialType;
      classification: string;
      borrowCount: number;
    }
  >();

  const monthlyTxRows: MonthlyTransactionRow[] = [];

  for (const tx of transactions) {
    const bDate = tx.date_borrowed ? new Date(tx.date_borrowed) : null;
    const rDate = tx.date_returned ? new Date(tx.date_returned) : null;
    const dueDate = tx.due_date ? new Date(tx.due_date) : null;

    const borrowedInMonth =
      Boolean(bDate && isValidDate(bDate) && bDate.getFullYear() === year && bDate.getMonth() === monthIndex);
    const returnedInMonth =
      Boolean(rDate && isValidDate(rDate) && rDate.getFullYear() === year && rDate.getMonth() === monthIndex);

    // Track previous month activity for delta comparison
    if (bDate && isValidDate(bDate) && bDate.getFullYear() === prevYear && bDate.getMonth() === prevMonthIndex) {
      previousMonthActivity += 1;
    }
    if (rDate && isValidDate(rDate) && rDate.getFullYear() === prevYear && rDate.getMonth() === prevMonthIndex) {
      previousMonthActivity += 1;
    }

    if (!borrowedInMonth && !returnedInMonth) continue;

    const mType = normalizeMaterialType(tx.books?.material_type);
    const category = tx.books?.classifications?.name ?? "Uncategorized";
    const isReturned = tx.status === "Returned" || Boolean(tx.date_returned);
    const txLate = isLateOrOverdue(tx, referenceNow);

    if (tx.student_id) studentSet.add(tx.student_id);

    if (!classificationMap.has(category)) {
      classificationMap.set(category, { borrows: 0, returns: 0 });
    }
    const catSlot = classificationMap.get(category)!;

    if (borrowedInMonth && bDate) {
      totalBorrows += 1;
      catSlot.borrows += 1;
      materialCounts.set(mType, (materialCounts.get(mType) ?? 0) + 1);

      const wb = weeklyBreakdown[getWeekBucketIndex(bDate.getDate())];
      wb.borrows += 1;
      if (txLate) wb.overdue += 1;

      if (!isReturned) {
        if (txLate) overdueCount += 1;
        else activeOnTime += 1;
      } else if (txLate) {
        overdueCount += 1;
      }

      if (tx.student_id) {
        const existing = topStudentMap.get(tx.student_id);
        if (existing) {
          existing.borrowCount += 1;
        } else {
          topStudentMap.set(tx.student_id, {
            studentId: tx.student_id,
            studentName: tx.students?.name ?? "Unknown Student",
            studentNumber: tx.students?.student_number ?? "—",
            studentSection: tx.students?.section ?? "—",
            borrowCount: 1,
          });
        }
      }

      if (tx.book_id) {
        const existingTitle = topTitleMap.get(tx.book_id);
        if (existingTitle) {
          existingTitle.borrowCount += 1;
        } else {
          topTitleMap.set(tx.book_id, {
            bookId: tx.book_id,
            title: tx.books?.title ?? "Unknown Material",
            author: tx.books?.author ?? "—",
            materialType: mType,
            classification: category,
            borrowCount: 1,
          });
        }
      }
    }

    if (returnedInMonth && rDate) {
      totalReturns += 1;
      catSlot.returns += 1;
      const wb = weeklyBreakdown[getWeekBucketIndex(rDate.getDate())];
      wb.returns += 1;
    }

    let statusLabel: MonthlyTransactionRow["statusLabel"];
    if (isReturned) {
      const wasLateReturn =
        Boolean(rDate && dueDate && isValidDate(rDate) && isValidDate(dueDate) && rDate.getTime() > dueDate.getTime());
      statusLabel = wasLateReturn ? "Returned Late" : "Returned";
    } else if (txLate) {
      statusLabel = "Overdue";
    } else {
      statusLabel = "Borrowed (On Time)";
    }

    const activityType: MonthlyTransactionRow["activityType"] =
      borrowedInMonth && returnedInMonth
        ? "Borrowed & Returned"
        : borrowedInMonth
        ? "Borrowed"
        : "Returned";

    const handledBy = tx.handled_by_name
      ? tx.handled_by_role
        ? `${tx.handled_by_name} (${tx.handled_by_role})`
        : tx.handled_by_name
      : "—";

    monthlyTxRows.push({
      id: tx.id,
      bookTitle: tx.books?.title ?? "Unknown Material",
      bookAuthor: tx.books?.author ?? "—",
      accessionNumber: tx.books?.accession_number ?? "—",
      materialType: mType,
      category,
      studentName: tx.students?.name ?? "Unknown Student",
      studentNumber: tx.students?.student_number ?? "—",
      studentSection: tx.students?.section ?? "—",
      dateBorrowed: tx.date_borrowed,
      dueDate: tx.due_date,
      dateReturned: tx.date_returned,
      statusLabel,
      activityType,
      handledBy,
    });
  }

  let busiestWeekLabel = "None";
  let busiestWeekCount = 0;
  for (const wb of weeklyBreakdown) {
    wb.totalActivity = wb.borrows + wb.returns;
    if (wb.totalActivity > busiestWeekCount) {
      busiestWeekCount = wb.totalActivity;
      busiestWeekLabel = `${wb.shortLabel} (${wb.totalActivity})`;
    }
  }

  monthlyTxRows.sort((a, b) => {
    const aTime = new Date(a.dateReturned ?? a.dateBorrowed).getTime();
    const bTime = new Date(b.dateReturned ?? b.dateBorrowed).getTime();
    return bTime - aTime;
  });

  const materialBreakdown = LIBRARY_MATERIAL_TYPES.map((type) => {
    const borrows = materialCounts.get(type) ?? 0;
    const sharePct = totalBorrows > 0 ? Math.round((borrows / totalBorrows) * 100) : 0;
    return { materialType: type, borrows, sharePct };
  }).filter((row) => row.borrows > 0);

  const classificationBreakdown = Array.from(classificationMap.entries())
    .map(([classification, counts]) => ({
      classification,
      borrows: counts.borrows,
      returns: counts.returns,
    }))
    .sort((a, b) => b.borrows + b.returns - (a.borrows + a.returns));

  const topStudents = Array.from(topStudentMap.values())
    .sort((a, b) => b.borrowCount - a.borrowCount || a.studentName.localeCompare(b.studentName))
    .slice(0, 8);

  const topTitles = Array.from(topTitleMap.values())
    .sort((a, b) => b.borrowCount - a.borrowCount || a.title.localeCompare(b.title))
    .slice(0, 8);

  const totalActivity = totalBorrows + totalReturns;

  return {
    year,
    monthIndex,
    monthName,
    monthLabel,
    monthKey,
    totalBorrows,
    totalReturns,
    activeOnTime,
    overdueCount,
    totalActivity,
    uniqueStudents: studentSet.size,
    previousMonthActivity,
    activityDelta: totalActivity - previousMonthActivity,
    busiestWeekLabel,
    weeklyBreakdown,
    materialBreakdown,
    classificationBreakdown,
    topStudents,
    topTitles,
    transactions: monthlyTxRows,
  };
}
