"use client";

import { useState, useMemo } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Copy,
  BookOpen,
  MapPin,
} from "lucide-react";
import Modal, { ConfirmModal } from "@/components/ui/modal";
import {
  DEFAULT_SECTION_COUNT,
  createDefaultSections,
  formatShelfLocationValue,
  saveShelfLocationsConfig,
  renameBookShelfLocations,
} from "@/lib/supabase/shelf-locations";
import { STAFF_RESTRICTED_MESSAGE } from "@/lib/permissions";
import type {
  BookWithClassification,
  Classification,
  ShelfLocationsConfig,
  ShelfSection,
  ShelfUnit,
} from "@/lib/types";

interface ShelfLocationsManagerProps {
  shelves: ShelfUnit[];
  updatedBy: string | null;
  books: BookWithClassification[];
  classifications: Classification[];
  canManage: boolean;
  onSaved: (config: ShelfLocationsConfig, syncedBookCount?: number) => void;
}

const SECTION_COUNT_PRESETS = [3, 4, 5, 6, 8];

export default function ShelfLocationsManager({
  shelves,
  updatedBy,
  books,
  classifications,
  canManage,
  onSaved,
}: ShelfLocationsManagerProps) {
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingShelf, setEditingShelf] = useState<ShelfUnit | null>(null);
  const [shelfName, setShelfName] = useState("");
  const [shelfDescription, setShelfDescription] = useState("");
  const [sections, setSections] = useState<ShelfSection[]>(() =>
    createDefaultSections(DEFAULT_SECTION_COUNT)
  );
  const [syncRenamedBooks, setSyncRenamedBooks] = useState(true);
  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation state
  const [shelfToDelete, setShelfToDelete] = useState<ShelfUnit | null>(null);

  // Count how many books are placed at each exact `shelf_location` string
  const bookCountByLocation = useMemo(() => {
    const counts = new Map<string, number>();
    for (const book of books) {
      const loc = book.shelf_location?.trim();
      if (!loc) continue;
      counts.set(loc, (counts.get(loc) ?? 0) + 1);
    }
    return counts;
  }, [books]);

  // All formatted location values managed by configured shelves
  const configuredLocationSet = useMemo(() => {
    const set = new Set<string>();
    for (const shelf of shelves) {
      for (const sec of shelf.sections) {
        set.add(formatShelfLocationValue(shelf.name, sec.name));
      }
    }
    return set;
  }, [shelves]);

  // Existing books with manually typed locations not yet in Settings
  const legacyLocations = useMemo(() => {
    const list: Array<{ location: string; count: number }> = [];
    for (const [loc, count] of bookCountByLocation.entries()) {
      if (!configuredLocationSet.has(loc)) {
        list.push({ location: loc, count });
      }
    }
    return list.sort((a, b) => b.count - a.count || a.location.localeCompare(b.location));
  }, [bookCountByLocation, configuredLocationSet]);

  const totalSections = useMemo(
    () => shelves.reduce((sum, s) => sum + s.sections.length, 0),
    [shelves]
  );

  const booksOnConfiguredShelves = useMemo(() => {
    let total = 0;
    for (const [loc, count] of bookCountByLocation.entries()) {
      if (configuredLocationSet.has(loc)) total += count;
    }
    return total;
  }, [bookCountByLocation, configuredLocationSet]);

  function openAddShelfModal(prefillName?: string) {
    setEditingShelf(null);
    setShelfName(prefillName ?? `Standing Shelf ${shelves.length + 1}`);
    setShelfDescription("");
    setSections(createDefaultSections(DEFAULT_SECTION_COUNT));
    setSyncRenamedBooks(true);
    setModalError(null);
    setFeedback(null);
    setModalOpen(true);
  }

  function openEditShelfModal(shelf: ShelfUnit) {
    setEditingShelf(shelf);
    setShelfName(shelf.name);
    setShelfDescription(shelf.description ?? "");
    setSections(shelf.sections.map((sec) => ({ ...sec })));
    setSyncRenamedBooks(true);
    setModalError(null);
    setFeedback(null);
    setModalOpen(true);
  }

  function applySectionCountPreset(targetCount: number) {
    setSections((prev) => {
      if (targetCount === prev.length) return prev;
      if (targetCount > prev.length) {
        const extra = Array.from({ length: targetCount - prev.length }, (_, i) => {
          const num = prev.length + i + 1;
          return {
            id: `sec-${num}-${Math.random().toString(36).slice(2, 7)}`,
            name: `Section ${num}`,
            subject: null,
          };
        });
        return [...prev, ...extra];
      }
      return prev.slice(0, targetCount);
    });
  }

  function updateSectionRow(index: number, patch: Partial<ShelfSection>) {
    setSections((prev) =>
      prev.map((sec, i) => (i === index ? { ...sec, ...patch } : sec))
    );
  }

  function addSectionRow() {
    setSections((prev) => [
      ...prev,
      {
        id: `sec-${prev.length + 1}-${Math.random().toString(36).slice(2, 7)}`,
        name: `Section ${prev.length + 1}`,
        subject: null,
      },
    ]);
  }

  function removeSectionRow(index: number) {
    if (sections.length <= 1) return;
    setSections((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveShelf() {
    if (!canManage) {
      setModalError(STAFF_RESTRICTED_MESSAGE);
      return;
    }

    const cleanName = shelfName.trim();
    if (!cleanName) {
      setModalError("Shelf name is required (e.g., Standing Shelf 1).");
      return;
    }

    // Prevent duplicate shelf names (case-insensitive)
    const duplicateShelf = shelves.find(
      (s) =>
        s.id !== editingShelf?.id &&
        s.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateShelf) {
      setModalError(`A shelf named "${duplicateShelf.name}" already exists.`);
      return;
    }

    const cleanedSections: ShelfSection[] = [];
    const seenSectionNames = new Set<string>();
    for (const sec of sections) {
      const name = sec.name.trim();
      if (!name) continue;
      const lower = name.toLowerCase();
      if (seenSectionNames.has(lower)) {
        setModalError(`Duplicate section name "${name}" inside this shelf.`);
        return;
      }
      seenSectionNames.add(lower);
      cleanedSections.push({
        id: sec.id,
        name,
        subject: sec.subject?.trim() || null,
      });
    }

    if (cleanedSections.length === 0) {
      setModalError("Add at least one section to this shelf.");
      return;
    }

    setSaving(true);
    setModalError(null);
    setFeedback(null);

    try {
      const nextShelf: ShelfUnit = {
        id:
          editingShelf?.id ??
          `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        description: shelfDescription.trim() || null,
        sections: cleanedSections,
      };

      const nextShelves = editingShelf
        ? shelves.map((s) => (s.id === editingShelf.id ? nextShelf : s))
        : [...shelves, nextShelf];

      // Compute any renamed shelf/section pairs so existing books can stay in sync
      const renames: Array<{ from: string; to: string }> = [];
      if (editingShelf && syncRenamedBooks) {
        for (const oldSec of editingShelf.sections) {
          const matchingNew = cleanedSections.find((s) => s.id === oldSec.id);
          if (!matchingNew) continue;
          const oldLabel = formatShelfLocationValue(editingShelf.name, oldSec.name);
          const newLabel = formatShelfLocationValue(nextShelf.name, matchingNew.name);
          if (oldLabel !== newLabel) {
            renames.push({ from: oldLabel, to: newLabel });
          }
        }
      }

      const saved = await saveShelfLocationsConfig(nextShelves);
      const syncedBooks =
        renames.length > 0 ? await renameBookShelfLocations(renames) : 0;

      setModalOpen(false);
      setEditingShelf(null);
      onSaved(saved, syncedBooks);
      setFeedback({
        type: "success",
        message: editingShelf
          ? `Updated "${nextShelf.name}" (${nextShelf.sections.length} section${nextShelf.sections.length === 1 ? "" : "s"})${
              syncedBooks > 0
                ? ` and updated ${syncedBooks} existing catalog record${syncedBooks === 1 ? "" : "s"}`
                : ""
            }.`
          : `Added "${nextShelf.name}" with ${nextShelf.sections.length} separated section${nextShelf.sections.length === 1 ? "" : "s"}. It is now available in the Add/Edit Material form.`,
      });
    } catch (e) {
      setModalError(
        e instanceof Error ? e.message : "Failed to save shelf location."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicateShelf(shelf: ShelfUnit) {
    if (!canManage || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      let candidateNum = shelves.length + 1;
      let nextName = `${shelf.name} (Copy)`;
      if (/^Standing Shelf \d+$/i.test(shelf.name.trim())) {
        while (
          shelves.some(
            (s) =>
              s.name.trim().toLowerCase() ===
              `standing shelf ${candidateNum}`
          )
        ) {
          candidateNum += 1;
        }
        nextName = `Standing Shelf ${candidateNum}`;
      }

      const newId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const copy: ShelfUnit = {
        id: newId,
        name: nextName,
        description: shelf.description ?? null,
        sections: shelf.sections.map((sec, idx) => ({
          id: `${newId}-sec-${idx + 1}`,
          name: sec.name,
          subject: sec.subject ?? null,
        })),
      };

      const saved = await saveShelfLocationsConfig([...shelves, copy]);
      onSaved(saved);
      setFeedback({
        type: "success",
        message: `Duplicated "${shelf.name}" as "${copy.name}" (${copy.sections.length} sections).`,
      });
    } catch (e) {
      setFeedback({
        type: "error",
        message: e instanceof Error ? e.message : "Failed to duplicate shelf.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteShelf() {
    if (!shelfToDelete || !canManage) return;
    setSaving(true);
    setFeedback(null);
    try {
      const deletedName = shelfToDelete.name;
      const remaining = shelves.filter((s) => s.id !== shelfToDelete.id);
      const saved = await saveShelfLocationsConfig(remaining);
      setShelfToDelete(null);
      onSaved(saved);
      setFeedback({
        type: "success",
        message: `Removed "${deletedName}" from reusable shelf settings. Existing book records retain their saved location text.`,
      });
    } catch (e) {
      setShelfToDelete(null);
      setFeedback({
        type: "error",
        message: e instanceof Error ? e.message : "Failed to delete shelf.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Summary Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Library Shelf Locations &amp; Sections
            </h3>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Define your library&apos;s standing shelves and their separated sections (for example, a standing shelf with 5 sections) so librarians can select locations from a reusable list instead of retyping them for every book.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => openAddShelfModal()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors shrink-0 self-start"
            >
              <Plus className="w-4 h-4" />
              Add Shelf
            </button>
          )}
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-slate-100">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
            <p className="text-xs font-medium text-slate-500">Standing Shelves</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{shelves.length}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
            <p className="text-xs font-medium text-slate-500">Total Sections</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{totalSections}</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-100">
            <p className="text-xs font-medium text-emerald-700">Materials Placed</p>
            <p className="text-xl font-bold text-emerald-900 mt-0.5">{booksOnConfiguredShelves}</p>
          </div>
        </div>

        {!canManage && (
          <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
            {STAFF_RESTRICTED_MESSAGE} Shelf locations are read-only for your account.
          </div>
        )}

        {feedback && (
          <div
            className={`mt-4 p-3 rounded-lg border text-sm flex items-center gap-2 ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      {/* Visual Standing Shelf Cards */}
      {shelves.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
          <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h4 className="text-sm font-semibold text-slate-800">
            No Shelf Locations Configured Yet
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Add your first standing shelf with separated sections so staff can pick consistent locations when cataloging library materials.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => openAddShelfModal("Standing Shelf 1")}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Standing Shelf (5 Sections)
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {shelves.map((shelf) => {
            const shelfBookTotal = shelf.sections.reduce((sum, sec) => {
              const key = formatShelfLocationValue(shelf.name, sec.name);
              return sum + (bookCountByLocation.get(key) ?? 0);
            }, 0);

            return (
              <div
                key={shelf.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col shadow-xs"
              >
                {/* Shelf Header (Top of Standing Shelf Unit) */}
                <div className="px-4 py-3.5 bg-slate-900 text-white flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h4 className="font-semibold text-sm sm:text-base truncate">
                        {shelf.name}
                      </h4>
                    </div>
                    {shelf.description && (
                      <p className="text-xs text-slate-300 mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0 text-slate-400" />
                        <span className="truncate">{shelf.description}</span>
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1">
                      {shelf.sections.length} separated section{shelf.sections.length === 1 ? "" : "s"} •{" "}
                      {shelfBookTotal} item{shelfBookTotal === 1 ? "" : "s"} placed
                    </p>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditShelfModal(shelf)}
                        title="Edit shelf and sections"
                        className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateShelf(shelf)}
                        disabled={saving}
                        title="Duplicate shelf structure"
                        className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShelfToDelete(shelf)}
                        title="Delete shelf"
                        className="p-1.5 rounded-lg text-slate-300 hover:text-red-300 hover:bg-red-500/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Stacked Shelf Compartments / Separated Sections */}
                <div className="p-3 bg-slate-50/80 flex-1">
                  <div className="rounded-lg border-2 border-slate-300/80 bg-white divide-y-2 divide-slate-200/90 overflow-hidden">
                    {shelf.sections.map((section, idx) => {
                      const locValue = formatShelfLocationValue(shelf.name, section.name);
                      const count = bookCountByLocation.get(locValue) ?? 0;

                      return (
                        <div
                          key={section.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-emerald-50/40 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="text-sm font-semibold text-slate-800">
                                  {section.name}
                                </span>
                                {section.subject && (
                                  <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-medium">
                                    {section.subject}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                                {locValue}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium shrink-0 ${
                              count > 0
                                ? "bg-slate-100 text-slate-700"
                                : "text-slate-400"
                            }`}
                          >
                            <BookOpen className="w-3 h-3" />
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Existing Custom / Legacy Shelf Locations Detected in Books */}
      {legacyLocations.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h4 className="text-sm font-semibold text-slate-800">
            Other Shelf Locations Currently Used in Catalog ({legacyLocations.length})
          </h4>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">
            These locations were typed manually on existing books before being added to Settings. They remain preserved when editing those books.
          </p>
          <div className="flex flex-wrap gap-2">
            {legacyLocations.map((item) => (
              <span
                key={item.location}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
              >
                <span className="font-mono">{item.location}</span>
                <span className="text-slate-400">({item.count})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {updatedBy && (
        <p className="text-xs text-slate-400">
          Shelf locations last updated by: {updatedBy}
        </p>
      )}

      {/* Add / Edit Standing Shelf Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingShelf ? `Edit ${editingShelf.name}` : "Add Standing Shelf"}
        subtitle="Set up a shelf unit and its separated sections so staff can reuse them when cataloging materials."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveShelf}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : editingShelf
                ? "Save Shelf Changes"
                : "Save Shelf"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Shelf Name *
              </label>
              <input
                type="text"
                value={shelfName}
                onChange={(e) => setShelfName(e.target.value)}
                placeholder="e.g., Standing Shelf 1, Reference Shelf A"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Area / Floor Note (Optional)
              </label>
              <input
                type="text"
                value={shelfDescription}
                onChange={(e) => setShelfDescription(e.target.value)}
                placeholder="e.g., Main Reading Area — Left Wall"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Separated Sections Builder */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <label className="block text-sm font-semibold text-slate-800">
                  Separated Sections ({sections.length})
                </label>
                <p className="text-xs text-slate-500">
                  Label each shelf compartment and optionally note the category/subject stored in it.
                </p>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[11px] text-slate-500 mr-1">Sections:</span>
                {SECTION_COUNT_PRESETS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => applySectionCountPreset(count)}
                    className={`px-2 py-0.5 rounded text-xs font-medium border transition-colors ${
                      sections.length === count
                        ? "bg-emerald-700 text-white border-emerald-700"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            <datalist id="library-category-suggestions">
              {classifications.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {sections.map((section, idx) => (
                <div
                  key={section.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
                >
                  <span className="w-6 h-6 rounded bg-white border border-slate-200 text-xs font-bold text-slate-600 flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={section.name}
                      onChange={(e) =>
                        updateSectionRow(idx, { name: e.target.value })
                      }
                      placeholder={`Section ${idx + 1}`}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      list="library-category-suggestions"
                      value={section.subject ?? ""}
                      onChange={(e) =>
                        updateSectionRow(idx, { subject: e.target.value })
                      }
                      placeholder="Subject / Category (optional)"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSectionRow(idx)}
                    disabled={sections.length <= 1}
                    title="Remove section"
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-30 self-end sm:self-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addSectionRow}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Section
            </button>
          </div>

          {editingShelf && (
            <label className="flex items-center gap-2 pt-2 border-t border-slate-100 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncRenamedBooks}
                onChange={(e) => setSyncRenamedBooks(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-600">
                Automatically update shelf location on existing books if shelf or section names change
              </span>
            </label>
          )}
        </div>
      </Modal>

      {/* Delete Shelf Confirm Modal */}
      <ConfirmModal
        open={!!shelfToDelete}
        onClose={() => !saving && setShelfToDelete(null)}
        onConfirm={handleDeleteShelf}
        title="Delete Shelf"
        message={
          shelfToDelete
            ? `Remove "${shelfToDelete.name}" (${shelfToDelete.sections.length} section${shelfToDelete.sections.length === 1 ? "" : "s"}) from reusable shelf settings? Existing books will keep their saved shelf location text.`
            : ""
        }
        confirming={saving}
      />
    </div>
  );
}
