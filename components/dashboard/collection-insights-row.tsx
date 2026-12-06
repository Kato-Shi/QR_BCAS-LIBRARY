"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  LIBRARY_MATERIAL_TYPES,
  MATERIAL_TYPE_META,
  normalizeMaterialType,
  type LibraryMaterialType,
} from "@/lib/materials";
import { GRADE_LEVEL_GROUPS, getGradeLevelGroup } from "@/lib/grade-levels";
import { getSafeCoverImageSrc } from "@/lib/book-covers";
import type { BookWithClassification, ShelfUnit } from "@/lib/types";

interface CollectionInsightsRowProps {
  books: BookWithClassification[];
  shelves: ShelfUnit[];
  loading: boolean;
}

const MATERIAL_BAR_COLORS: Record<LibraryMaterialType, string> = {
  Book: "bg-emerald-600",
  Magazine: "bg-violet-500",
  Journal: "bg-blue-600",
  Newspaper: "bg-slate-600",
  Map: "bg-cyan-600",
  Globe: "bg-indigo-600",
  Thesis: "bg-amber-600",
  "Other Material": "bg-teal-600",
};

const DIVISION_BAR_COLORS: Record<string, string> = {
  elementary: "bg-sky-500",
  "junior-high": "bg-indigo-500",
  "senior-high": "bg-violet-500",
  college: "bg-emerald-600",
  "all-levels": "bg-amber-500",
};

export default function CollectionInsightsRow({
  books,
  shelves,
  loading,
}: CollectionInsightsRowProps) {
  const materialStats = useMemo(() => {
    const counts = new Map<
      LibraryMaterialType,
      { total: number; available: number }
    >();
    for (const type of LIBRARY_MATERIAL_TYPES) {
      counts.set(type, { total: 0, available: 0 });
    }
    for (const b of books) {
      const type = normalizeMaterialType(b.material_type);
      const entry = counts.get(type);
      if (entry) {
        entry.total++;
        if (b.status === "Available") entry.available++;
      }
    }
    const rows = LIBRARY_MATERIAL_TYPES.map((type) => ({
      type,
      label: MATERIAL_TYPE_META[type].plural,
      total: counts.get(type)?.total ?? 0,
      available: counts.get(type)?.available ?? 0,
    }));

    const populated = rows
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total);
    const zeroTypes = rows.filter((r) => r.total === 0);
    const maxCount = Math.max(1, ...populated.map((r) => r.total));

    return { populated, zeroTypes, maxCount };
  }, [books]);

  const gradeStats = useMemo(() => {
    const byDivision = new Map<string, { total: number; available: number }>();
    for (const group of GRADE_LEVEL_GROUPS) {
      byDivision.set(group.id, { total: 0, available: 0 });
    }

    let taggedTotal = 0;
    for (const b of books) {
      const group = getGradeLevelGroup(b.grade_level);
      if (group) {
        taggedTotal++;
        const entry = byDivision.get(group.id);
        if (entry) {
          entry.total++;
          if (b.status === "Available") entry.available++;
        }
      }
    }

    const rows = GRADE_LEVEL_GROUPS.map((group) => ({
      id: group.id,
      label: group.label,
      total: byDivision.get(group.id)?.total ?? 0,
      available: byDivision.get(group.id)?.available ?? 0,
    }));

    const maxCount = Math.max(1, ...rows.map((r) => r.total));
    const generalCount = Math.max(0, books.length - taggedTotal);

    return { rows, taggedTotal, generalCount, maxCount };
  }, [books]);

  const shelfStats = useMemo(() => {
    const totalSections = shelves.reduce((sum, s) => sum + s.sections.length, 0);

    let shelvedCount = 0;
    let coverCount = 0;
    let libraryUseOnlyCount = 0;

    const unitCounts = shelves.map((unit) => {
      const prefix = `${unit.name.trim().toLowerCase()} ·`;
      const exactName = unit.name.trim().toLowerCase();
      let count = 0;
      for (const b of books) {
        const loc = (b.shelf_location ?? "").trim().toLowerCase();
        if (loc && (loc === exactName || loc.startsWith(prefix))) {
          count++;
        }
      }
      return {
        id: unit.id,
        name: unit.name,
        sectionsCount: unit.sections.length,
        itemCount: count,
      };
    });

    for (const b of books) {
      if (b.shelf_location && b.shelf_location.trim()) shelvedCount++;
      if (getSafeCoverImageSrc(b.cover_image_url)) coverCount++;
      if (b.is_library_use_only) libraryUseOnlyCount++;
    }

    const total = books.length;
    const shelvedPct = total > 0 ? Math.round((shelvedCount / total) * 100) : 0;
    const coverPct = total > 0 ? Math.round((coverCount / total) * 100) : 0;

    return {
      totalShelves: shelves.length,
      totalSections,
      unitCounts: unitCounts.slice(0, 4),
      extraUnits: Math.max(0, unitCounts.length - 4),
      shelvedCount,
      shelvedPct,
      coverCount,
      coverPct,
      libraryUseOnlyCount,
      total,
    };
  }, [books, shelves]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* 1. Collection by Material Type */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Collection by Material
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Books, periodicals, maps, globes &amp; theses
            </p>
          </div>
          <Link
            href="/user/books"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 mt-0.5"
          >
            <span>Catalog</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="py-4 flex-1 space-y-3">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-3.5 w-32 bg-slate-100 rounded animate-pulse" />
                  <div className="h-2 w-full bg-slate-100 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : materialStats.populated.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 font-medium">
                No materials cataloged yet
              </p>
              <Link
                href="/user/books"
                className="inline-block mt-2 text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                Add first library material
              </Link>
            </div>
          ) : (
            materialStats.populated.map((row) => {
              const widthPct = Math.max(
                4,
                Math.round((row.total / materialStats.maxCount) * 100)
              );
              return (
                <div key={row.type}>
                  <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                    <span className="font-medium text-slate-800 truncate">
                      {row.label}
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">
                      <span className="font-semibold text-slate-900">
                        {row.total.toLocaleString()}
                      </span>
                      {" · "}
                      {row.available.toLocaleString()} avail
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${MATERIAL_BAR_COLORS[row.type]}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {!loading && materialStats.zeroTypes.length > 0 && (
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
            Not yet added:{" "}
            <span className="text-slate-600">
              {materialStats.zeroTypes.map((r) => r.label).join(", ")}
            </span>
          </div>
        )}
      </section>

      {/* 2. Learning Resources by Grade Division */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Learning Resources
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Materials organized by grade level
            </p>
          </div>
          <Link
            href="/user/learning-resources"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 mt-0.5"
          >
            <span>Explore</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="py-4 flex-1 space-y-3">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-3.5 w-36 bg-slate-100 rounded animate-pulse" />
                  <div className="h-2 w-full bg-slate-100 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : (
            gradeStats.rows.map((row) => {
              const widthPct =
                row.total > 0
                  ? Math.max(5, Math.round((row.total / gradeStats.maxCount) * 100))
                  : 0;
              return (
                <div key={row.id}>
                  <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                    <span className="font-medium text-slate-800 truncate">
                      {row.label}
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">
                      <span className="font-semibold text-slate-900">
                        {row.total.toLocaleString()}
                      </span>
                      {row.total > 0 && (
                        <>
                          {" · "}
                          {row.available.toLocaleString()} avail
                        </>
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    {widthPct > 0 && (
                      <div
                        className={`h-full rounded-full ${
                          DIVISION_BAR_COLORS[row.id] ?? "bg-emerald-600"
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="tabular-nums">
            {loading
              ? "—"
              : `${gradeStats.taggedTotal.toLocaleString()} tagged · ${gradeStats.generalCount.toLocaleString()} general`}
          </span>
          {!loading && gradeStats.taggedTotal === 0 && books.length > 0 && (
            <Link
              href="/user/learning-resources"
              className="font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Assign grades
            </Link>
          )}
        </div>
      </section>

      {/* 3. Shelf Locations & Catalog Readiness */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Shelves &amp; Catalog Health
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {loading
                ? "Loading shelf layout..."
                : `${shelfStats.totalShelves} shelf ${
                    shelfStats.totalShelves === 1 ? "unit" : "units"
                  } · ${shelfStats.totalSections} sections configured`}
            </p>
          </div>
          <Link
            href="/user/settings?tab=shelf-locations"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 mt-0.5"
          >
            <span>Configure</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="py-4 flex-1 flex flex-col justify-between gap-4">
          {/* Shelf Units list */}
          <div className="space-y-2.5">
            {loading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-5 w-full bg-slate-100 rounded animate-pulse"
                  />
                ))}
              </div>
            ) : shelfStats.unitCounts.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No standing shelves configured yet. Add reusable shelf sections
                in Settings.
              </p>
            ) : (
              <>
                {shelfStats.unitCounts.map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        {unit.name}
                      </p>
                      <p className="text-slate-400 tabular-nums">
                        {unit.sectionsCount}{" "}
                        {unit.sectionsCount === 1 ? "section" : "sections"}
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                      {unit.itemCount.toLocaleString()}{" "}
                      <span className="font-normal text-slate-500">
                        {unit.itemCount === 1 ? "item" : "items"}
                      </span>
                    </span>
                  </div>
                ))}
                {shelfStats.extraUnits > 0 && (
                  <p className="text-xs text-slate-400 tabular-nums">
                    +{shelfStats.extraUnits} more shelf{" "}
                    {shelfStats.extraUnits === 1 ? "unit" : "units"} in Settings
                  </p>
                )}
              </>
            )}
          </div>

          {/* Catalog completeness metrics separated by subtle hairline */}
          <div className="pt-3.5 border-t border-slate-100 space-y-2.5">
            <div>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="text-slate-600">Assigned to a shelf</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {loading
                    ? "—"
                    : `${shelfStats.shelvedCount.toLocaleString()} / ${shelfStats.total.toLocaleString()} (${shelfStats.shelvedPct}%)`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${loading ? 0 : shelfStats.shelvedPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="text-slate-600">Cover images uploaded</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {loading
                    ? "—"
                    : `${shelfStats.coverCount.toLocaleString()} / ${shelfStats.total.toLocaleString()} (${shelfStats.coverPct}%)`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${loading ? 0 : shelfStats.coverPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5 text-slate-500">
              <span>Library-use only items</span>
              <span className="font-medium text-slate-800 tabular-nums">
                {loading ? "—" : shelfStats.libraryUseOnlyCount.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
