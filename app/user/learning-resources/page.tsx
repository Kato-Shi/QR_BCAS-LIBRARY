"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  GraduationCap,
  Search,
  Plus,
  BookCopy,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Tag,
  X,
  ArrowRight,
  Printer,
} from "lucide-react";
import { getBooks, createBook, updateBook } from "@/lib/supabase/books";
import { getClassifications } from "@/lib/supabase/classifications";
import {
  getShelfUnits,
  formatShelfLocationValue,
} from "@/lib/supabase/shelf-locations";
import { getEffectiveSession } from "@/lib/client-session";
import { canEdit, STAFF_RESTRICTED_MESSAGE } from "@/lib/permissions";
import { getServerDateString, getServerNow } from "@/lib/server-clock";
import { requestPrint } from "@/lib/print";
import {
  getMaterialMeta,
  LIBRARY_MATERIAL_TYPES,
  normalizeMaterialType,
} from "@/lib/materials";
import { getSafeCoverImageSrc } from "@/lib/book-covers";
import {
  ALL_GRADE_LEVELS,
  GRADE_LEVEL_GROUPS,
  getGradeLevelBadgeClass,
  getGradeLevelGroup,
  getGradeLevelOrder,
  type GradeDivisionId,
} from "@/lib/grade-levels";
import Modal from "@/components/ui/modal";
import type {
  BookStatus,
  BookWithClassification,
  Classification,
  MaterialType,
  ShelfUnit,
  StaffRole,
} from "@/lib/types";

const statusStyles: Record<string, string> = {
  Available: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  Borrowed: "bg-blue-50 text-blue-700 border border-blue-200",
  Lost: "bg-red-50 text-red-700 border border-red-200",
  Damaged: "bg-amber-50 text-amber-700 border border-amber-200",
};

interface QuickAddResourceForm {
  title: string;
  author: string;
  accession_number: string;
  classification_id: string;
  shelf_location: string;
  material_type: MaterialType;
  grade_level: string;
  is_library_use_only: boolean;
  notes: string;
}

const initialAddForm: QuickAddResourceForm = {
  title: "",
  author: "",
  accession_number: "",
  classification_id: "",
  shelf_location: "",
  material_type: "Book",
  grade_level: "Grade 7",
  is_library_use_only: false,
  notes: "",
};

export default function LearningResourcesPage() {
  const [books, setBooks] = useState<BookWithClassification[]>([]);
  const [classifications, setClassifications] = useState<Classification[]>([]);
  const [shelfUnits, setShelfUnits] = useState<ShelfUnit[]>([]);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Filters
  const [selectedDivision, setSelectedDivision] = useState<GradeDivisionId | "all">("all");
  const [selectedGrade, setSelectedGrade] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [materialFilter, setMaterialFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Quick-assign existing materials modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTargetGrade, setAssignTargetGrade] = useState("Grade 7");
  const [assignSearch, setAssignSearch] = useState("");
  const [assignOnlyUnassigned, setAssignOnlyUnassigned] = useState(true);
  const [assignSelectedIds, setAssignSelectedIds] = useState<Set<string>>(new Set());
  const [assigning, setAssigning] = useState(false);

  // Add new learning resource modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState<QuickAddResourceForm>(initialAddForm);
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Inline grade update busy id
  const [updatingBookId, setUpdatingBookId] = useState<string | null>(null);

  const allowEdit = role ? canEdit(role) : true;
  const staffRestricted = role === "Staff";

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [booksData, classData, shelvesData, session] = await Promise.all([
        getBooks(),
        getClassifications(),
        getShelfUnits().catch(() => [] as ShelfUnit[]),
        getEffectiveSession(),
      ]);
      setBooks(booksData);
      setClassifications(classData);
      setShelfUnits(shelvesData);
      if (session) setRole(session.role);
      setError(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load learning resources."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- standard data-fetch pattern
  useEffect(() => { fetchData(); }, [fetchData]);

  // All materials tagged with a grade level
  const learningResources = useMemo(
    () => books.filter((b) => Boolean(b.grade_level)),
    [books]
  );

  // Counts per exact grade level
  const countByGrade = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of learningResources) {
      if (!item.grade_level) continue;
      map.set(item.grade_level, (map.get(item.grade_level) ?? 0) + 1);
    }
    return map;
  }, [learningResources]);

  // Division summaries
  const divisionSummaries = useMemo(() => {
    return GRADE_LEVEL_GROUPS.map((group) => {
      const items = learningResources.filter(
        (b) => getGradeLevelGroup(b.grade_level)?.id === group.id
      );
      const available = items.filter((b) => b.status === "Available").length;
      return {
        ...group,
        total: items.length,
        available,
      };
    });
  }, [learningResources]);

  // Grade chips to display under the division cards
  const visibleGradeChips = useMemo(() => {
    if (selectedDivision === "all") return ALL_GRADE_LEVELS;
    const grp = GRADE_LEVEL_GROUPS.find((g) => g.id === selectedDivision);
    return grp ? grp.levels : ALL_GRADE_LEVELS;
  }, [selectedDivision]);

  // Filtered learning resources
  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learningResources.filter((b) => {
      const grp = getGradeLevelGroup(b.grade_level);
      const resolvedType = normalizeMaterialType(b.material_type);
      const catName = b.classifications?.name ?? "";

      const matchDivision =
        selectedDivision === "all" || grp?.id === selectedDivision;
      const matchGrade =
        selectedGrade === "all" || b.grade_level === selectedGrade;
      const matchType =
        materialFilter === "all" || resolvedType === materialFilter;
      const matchCat =
        categoryFilter === "all" || catName === categoryFilter;
      const matchStatus =
        statusFilter === "all" || b.status === statusFilter;
      const matchSearch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.accession_number.toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q) ||
        (b.shelf_location ?? "").toLowerCase().includes(q) ||
        (b.grade_level ?? "").toLowerCase().includes(q);

      return (
        matchDivision &&
        matchGrade &&
        matchType &&
        matchCat &&
        matchStatus &&
        matchSearch
      );
    });
  }, [
    learningResources,
    selectedDivision,
    selectedGrade,
    materialFilter,
    categoryFilter,
    statusFilter,
    search,
  ]);

  // Group filtered resources by grade level in natural school order (Kindergarten -> Grade 12 -> College -> All)
  const groupedByGrade = useMemo(() => {
    const map = new Map<string, BookWithClassification[]>();
    for (const item of filteredResources) {
      const grade = item.grade_level ?? "All Grade Levels";
      const list = map.get(grade) ?? [];
      list.push(item);
      map.set(grade, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => {
        const diff = getGradeLevelOrder(a) - getGradeLevelOrder(b);
        return diff !== 0 ? diff : a.localeCompare(b);
      })
      .map(([grade, items]) => ({
        grade,
        group: getGradeLevelGroup(grade),
        items: items.sort((x, y) => x.title.localeCompare(y.title)),
      }));
  }, [filteredResources]);

  // Candidate books for the Assign Existing Materials modal
  const assignCandidates = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return books.filter((b) => {
      if (assignOnlyUnassigned && b.grade_level) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.accession_number.toLowerCase().includes(q) ||
        (b.classifications?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [books, assignSearch, assignOnlyUnassigned]);

  const openAddModalForGrade = (grade?: string) => {
    const defaultGrade =
      grade && grade !== "all"
        ? grade
        : selectedGrade !== "all"
        ? selectedGrade
        : selectedDivision !== "all"
        ? GRADE_LEVEL_GROUPS.find((g) => g.id === selectedDivision)?.levels[0] ?? "Grade 7"
        : "Grade 7";
    setAddForm({ ...initialAddForm, grade_level: defaultGrade });
    setAddError(null);
    setAddModalOpen(true);
  };

  const openAssignModalForGrade = (grade?: string) => {
    const defaultGrade =
      grade && grade !== "all"
        ? grade
        : selectedGrade !== "all"
        ? selectedGrade
        : selectedDivision !== "all"
        ? GRADE_LEVEL_GROUPS.find((g) => g.id === selectedDivision)?.levels[0] ?? "Grade 7"
        : "Grade 7";
    setAssignTargetGrade(defaultGrade);
    setAssignSearch("");
    setAssignOnlyUnassigned(true);
    setAssignSelectedIds(new Set());
    setAssignModalOpen(true);
  };

  const handleAssignSubmit = async () => {
    if (!allowEdit) {
      setFeedback({ type: "error", message: STAFF_RESTRICTED_MESSAGE });
      return;
    }
    if (assignSelectedIds.size === 0 || !assignTargetGrade) return;
    setAssigning(true);
    setFeedback(null);
    try {
      const ids = Array.from(assignSelectedIds);
      for (const id of ids) {
        await updateBook(id, { grade_level: assignTargetGrade });
      }
      setAssignModalOpen(false);
      await fetchData();
      setFeedback({
        type: "success",
        message: `Assigned ${ids.length} material${ids.length === 1 ? "" : "s"} to ${assignTargetGrade}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to assign materials.",
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleAddResourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !addForm.title.trim() ||
      !addForm.author.trim() ||
      !addForm.accession_number.trim() ||
      !addForm.classification_id
    ) {
      setAddError("Title, author/creator, accession number, and category are required.");
      return;
    }
    setAdding(true);
    setAddError(null);
    setFeedback(null);
    try {
      await createBook({
        title: addForm.title.trim(),
        author: addForm.author.trim(),
        accession_number: addForm.accession_number.trim(),
        classification_id: addForm.classification_id,
        shelf_location: addForm.shelf_location || null,
        material_type: addForm.material_type,
        status: "Available" as BookStatus,
        is_library_use_only: addForm.is_library_use_only,
        notes: addForm.notes.trim() || null,
        grade_level: addForm.grade_level || null,
      });
      setAddModalOpen(false);
      await fetchData();
      setFeedback({
        type: "success",
        message: `Added "${addForm.title.trim()}" under ${addForm.grade_level}.`,
      });
    } catch (err: unknown) {
      setAddError(
        err instanceof Error ? err.message : "Failed to add learning resource."
      );
    } finally {
      setAdding(false);
    }
  };

  const handleQuickChangeGrade = async (
    book: BookWithClassification,
    nextGrade: string
  ) => {
    if (!allowEdit || updatingBookId) return;
    setUpdatingBookId(book.id);
    setFeedback(null);
    try {
      await updateBook(book.id, { grade_level: nextGrade || null });
      await fetchData();
      setFeedback({
        type: "success",
        message: nextGrade
          ? `Moved "${book.title}" to ${nextGrade}.`
          : `Removed grade-level tag from "${book.title}" (still available in Library Materials).`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update grade level.",
      });
    } finally {
      setUpdatingBookId(null);
    }
  };

  const handlePrint = () => {
    requestPrint({
      title:
        selectedGrade !== "all"
          ? `Learning Resources — ${selectedGrade}`
          : "BCAS Library — Learning Resources by Grade Level",
      filename: `bcas_learning_resources_${getServerDateString()}.html`,
    });
  };

  const toggleAssignSelect = (id: string) => {
    setAssignSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 animate-fade-in-up stagger-1 no-print">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Learning Resources
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Educational materials organized by grade level across Elementary, Junior High, Senior High, and College.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrint}
            className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print List
          </button>
          {allowEdit && (
            <>
              <button
                type="button"
                onClick={() => openAssignModalForGrade()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
              >
                <Tag className="w-4 h-4" />
                Assign Existing
              </button>
              <button
                type="button"
                onClick={() => openAddModalForGrade()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Resource
              </button>
            </>
          )}
        </div>
      </div>

      {/* Division Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-5 animate-fade-in-up stagger-1 no-print">
        {divisionSummaries.map((div) => {
          const active = selectedDivision === div.id;
          return (
            <button
              key={div.id}
              type="button"
              onClick={() => {
                if (active) {
                  setSelectedDivision("all");
                } else {
                  setSelectedDivision(div.id);
                  setSelectedGrade("all");
                }
              }}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                active
                  ? "bg-emerald-800 text-white border-emerald-800 shadow-sm"
                  : "bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold ${
                    active ? "text-emerald-100" : "text-slate-500"
                  }`}
                >
                  {div.label}
                </span>
                <GraduationCap
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-emerald-200" : "text-slate-400"
                  }`}
                />
              </div>
              <p className="text-2xl font-bold mt-1.5">{div.total}</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  active ? "text-emerald-200" : "text-slate-400"
                }`}
              >
                {div.available} available
              </p>
            </button>
          );
        })}
      </div>

      {/* Grade Level Quick Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 no-print">
        <button
          type="button"
          onClick={() => setSelectedGrade("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors ${
            selectedGrade === "all"
              ? "bg-emerald-700 text-white border-emerald-700"
              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
          }`}
        >
          All {selectedDivision === "all" ? "Grades" : GRADE_LEVEL_GROUPS.find((g) => g.id === selectedDivision)?.shortLabel} (
          {selectedDivision === "all"
            ? learningResources.length
            : divisionSummaries.find((d) => d.id === selectedDivision)?.total ?? 0}
          )
        </button>
        {visibleGradeChips.map((level) => {
          const count = countByGrade.get(level) ?? 0;
          const active = selectedGrade === level;
          return (
            <button
              key={level}
              type="button"
              onClick={() => setSelectedGrade(active ? "all" : level)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors ${
                active
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : count > 0
                  ? "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  : "bg-slate-50 text-slate-400 border-slate-200/80 hover:text-slate-600"
              }`}
            >
              {level} ({count})
            </button>
          );
        })}
      </div>

      {/* Main Content Container */}
      <div
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 animate-fade-in-up stagger-2"
        data-print-area
      >
        <div className="hidden print:block mb-4 print-header">
          <h2 className="text-xl font-bold text-slate-900">
            BCAS Library — Learning Resources by Grade Level
          </h2>
          <p className="text-sm text-slate-500">
            Generated {getServerNow().toLocaleString()} • {filteredResources.length} resource(s)
          </p>
        </div>

        {staffRestricted && (
          <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800 no-print">
            {STAFF_RESTRICTED_MESSAGE} Learning resource grade assignments are read-only for your account.
          </div>
        )}

        {feedback && (
          <div
            className={`mb-4 p-3 rounded-lg border text-sm flex items-center justify-between gap-2 no-print ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              {feedback.message}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-0.5 rounded hover:bg-black/5"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6 no-print">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search learning resources by title, author, accession #, shelf, or grade..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <div className="relative flex-1 sm:flex-none">
              <select
                value={materialFilter}
                onChange={(e) => setMaterialFilter(e.target.value)}
                className="w-full sm:w-auto appearance-none pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              >
                <option value="all">Material Type</option>
                {LIBRARY_MATERIAL_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <Filter className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            </div>
            <div className="relative flex-1 sm:flex-none">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full sm:w-auto appearance-none pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              >
                <option value="all">Category</option>
                {classifications.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Filter className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            </div>
            <div className="relative flex-1 sm:flex-none">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto appearance-none pl-3 pr-8 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              >
                <option value="all">Status</option>
                <option value="Available">Available</option>
                <option value="Borrowed">Borrowed</option>
                <option value="Lost">Lost</option>
                <option value="Damaged">Damaged</option>
              </select>
              <Filter className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Loading learning resources...
          </div>
        ) : groupedByGrade.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            <GraduationCap className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-800">
              {learningResources.length === 0
                ? "No Materials Tagged by Grade Level Yet"
                : "No Matching Learning Resources"}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {learningResources.length === 0
                ? "Organize textbooks, modules, maps, globes, and reference materials by assigning them to a grade level (Kindergarten through College)."
                : "Try adjusting your grade level, division, or search filters — or assign more materials to this grade level."}
            </p>
            {allowEdit && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 no-print">
                <button
                  type="button"
                  onClick={() => openAssignModalForGrade()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Assign Existing Catalog Materials
                </button>
                <button
                  type="button"
                  onClick={() => openAddModalForGrade()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add New Learning Resource
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByGrade.map(({ grade, group, items }) => (
              <section
                key={grade}
                className="rounded-xl border border-slate-200 overflow-hidden"
              >
                {/* Grade Section Header */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${getGradeLevelBadgeClass(
                        grade
                      )}`}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      {grade}
                    </span>
                    {group && group.label !== grade && (
                      <span className="text-xs text-slate-500 hidden sm:inline">
                        {group.label}
                      </span>
                    )}
                    <span className="text-xs font-medium text-slate-400">
                      • {items.length} resource{items.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  {allowEdit && (
                    <div className="flex items-center gap-2 no-print">
                      <button
                        type="button"
                        onClick={() => openAssignModalForGrade(grade)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-emerald-700 hover:border-emerald-300 transition-colors"
                      >
                        <Tag className="w-3 h-3" />
                        Assign
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddModalForGrade(grade)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        Add
                      </button>
                    </div>
                  )}
                </div>

                {/* Resource Cards Grid */}
                <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 bg-white">
                  {items.map((book) => {
                    const coverSrc = getSafeCoverImageSrc(book.cover_image_url);
                    const meta = getMaterialMeta(book.material_type);
                    const isUpdating = updatingBookId === book.id;

                    return (
                      <div
                        key={book.id}
                        className="flex items-start gap-3.5 p-3.5 rounded-xl border border-slate-200/90 hover:border-emerald-200 hover:bg-slate-50/40 transition-colors"
                      >
                        {/* Cover */}
                        <div className="w-12 h-16 rounded-md border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                          {coverSrc ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={coverSrc}
                              alt={`${book.title} cover`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <BookCopy className="w-5 h-5 text-slate-300" />
                          )}
                        </div>

                        {/* Metadata */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span
                              className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span
                              className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                statusStyles[book.status] ??
                                "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {book.status}
                            </span>
                            {book.is_library_use_only && (
                              <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                Library Use Only
                              </span>
                            )}
                          </div>

                          <p className="font-semibold text-sm text-slate-900 leading-snug">
                            {book.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {book.author}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-500">
                            {book.classifications?.name && (
                              <span>{book.classifications.name}</span>
                            )}
                            <span className="font-mono text-slate-400">
                              #{book.accession_number}
                            </span>
                            {book.shelf_location && (
                              <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                                <Layers className="w-3 h-3 text-slate-400" />
                                {book.shelf_location}
                              </span>
                            )}
                          </div>

                          {/* Quick Grade Reassignment */}
                          {allowEdit && (
                            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 no-print">
                              <select
                                aria-label={`Change grade level for ${book.title}`}
                                value={book.grade_level ?? ""}
                                disabled={isUpdating}
                                onChange={(e) =>
                                  handleQuickChangeGrade(book, e.target.value)
                                }
                                className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                              >
                                <option value="">Remove from grade level</option>
                                {GRADE_LEVEL_GROUPS.map((g) => (
                                  <optgroup key={g.id} label={g.label}>
                                    {g.levels.map((lvl) => (
                                      <option key={lvl} value={lvl}>
                                        {lvl}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                              <Link
                                href="/user/books"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 shrink-0"
                              >
                                Full Catalog
                                <ArrowRight className="w-3 h-3" />
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Assign Existing Materials to Grade Level Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => !assigning && setAssignModalOpen(false)}
        title="Assign Materials to Grade Level"
        subtitle="Select existing books or library materials to organize them under a specific grade level."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              disabled={assigning}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAssignSubmit}
              disabled={assigning || assignSelectedIds.size === 0}
              className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors disabled:opacity-50"
            >
              {assigning
                ? "Assigning..."
                : `Assign ${assignSelectedIds.size} to ${assignTargetGrade}`}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Target Grade Level *
              </label>
              <select
                value={assignTargetGrade}
                onChange={(e) => setAssignTargetGrade(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {GRADE_LEVEL_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {group.levels.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Find Catalog Material
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Search title, author, accession #..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={assignOnlyUnassigned}
                onChange={(e) => setAssignOnlyUnassigned(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Show unassigned materials only
            </label>
            <span className="text-xs text-slate-500">
              {assignSelectedIds.size} selected
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {assignCandidates.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No matching materials found.
              </p>
            ) : (
              assignCandidates.slice(0, 100).map((book) => {
                const checked = assignSelectedIds.has(book.id);
                return (
                  <label
                    key={book.id}
                    className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                      checked ? "bg-emerald-50/60" : "hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAssignSelect(book.id)}
                      className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-800">
                          {book.title}
                        </span>
                        <span
                          className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            getMaterialMeta(book.material_type).badgeClass
                          }`}
                        >
                          {getMaterialMeta(book.material_type).label}
                        </span>
                        {book.grade_level && (
                          <span
                            className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${getGradeLevelBadgeClass(
                              book.grade_level
                            )}`}
                          >
                            {book.grade_level}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {book.author} • #{book.accession_number}
                        {book.classifications?.name
                          ? ` • ${book.classifications.name}`
                          : ""}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Add New Learning Resource Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => !adding && setAddModalOpen(false)}
        title="Add Learning Resource"
        subtitle="Add a new educational material directly to a grade level."
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              disabled={adding}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-learning-resource-form"
              disabled={adding}
              className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors disabled:opacity-50"
            >
              {adding ? "Saving..." : "Add Resource"}
            </button>
          </>
        }
      >
        <form
          id="add-learning-resource-form"
          onSubmit={handleAddResourceSubmit}
          className="space-y-4"
        >
          {addError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {addError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Grade Level *
              </label>
              <select
                value={addForm.grade_level}
                onChange={(e) =>
                  setAddForm({ ...addForm, grade_level: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {GRADE_LEVEL_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {group.levels.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Material Type *
              </label>
              <select
                value={addForm.material_type}
                onChange={(e) =>
                  setAddForm({
                    ...addForm,
                    material_type: e.target.value as MaterialType,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {LIBRARY_MATERIAL_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Title *
              </label>
              <input
                type="text"
                value={addForm.title}
                onChange={(e) =>
                  setAddForm({ ...addForm, title: e.target.value })
                }
                placeholder="e.g. Science 7 Learner's Module"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {getMaterialMeta(addForm.material_type).creatorLabel} *
              </label>
              <input
                type="text"
                value={addForm.author}
                onChange={(e) =>
                  setAddForm({ ...addForm, author: e.target.value })
                }
                placeholder={
                  getMaterialMeta(addForm.material_type).creatorPlaceholder
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Accession Number *
              </label>
              <input
                type="text"
                value={addForm.accession_number}
                onChange={(e) =>
                  setAddForm({ ...addForm, accession_number: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Category *
              </label>
              <select
                value={addForm.classification_id}
                onChange={(e) =>
                  setAddForm({ ...addForm, classification_id: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select category</option>
                {classifications.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Shelf Location
              </label>
              {shelfUnits.length > 0 ? (
                <select
                  value={addForm.shelf_location}
                  onChange={(e) =>
                    setAddForm({ ...addForm, shelf_location: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">Select shelf &amp; section</option>
                  {shelfUnits.map((shelf) => (
                    <optgroup key={shelf.id} label={shelf.name}>
                      {shelf.sections.map((section) => {
                        const val = formatShelfLocationValue(
                          shelf.name,
                          section.name
                        );
                        return (
                          <option key={section.id} value={val}>
                            {section.name}
                            {section.subject ? ` — ${section.subject}` : ""}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={addForm.shelf_location}
                  onChange={(e) =>
                    setAddForm({ ...addForm, shelf_location: e.target.value })
                  }
                  placeholder="e.g. Standing Shelf 1 · Section 2"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Notes / Subject Details
              </label>
              <textarea
                rows={2}
                value={addForm.notes}
                onChange={(e) =>
                  setAddForm({ ...addForm, notes: e.target.value })
                }
                placeholder="Curriculum subject, quarter, edition, or usage notes..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addForm.is_library_use_only}
                  onChange={(e) =>
                    setAddForm({
                      ...addForm,
                      is_library_use_only: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-sm font-medium text-slate-700">
                  Library Use Only (cannot be checked out)
                </span>
              </label>
            </div>
          </div>
        </form>
      </Modal>
    </>
  );
}
