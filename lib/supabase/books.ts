import { createClient } from "@/utils/client";
import { logActivity, getCurrentActor } from "@/lib/supabase/activity-logs";
import { archiveRecord } from "@/lib/supabase/archive";
import { ensureServerNow } from "@/lib/server-clock";
import {
  encodeMaterialInNotes,
  isMaterialEnumError,
  normalizeBookMaterial,
  normalizeMaterialType,
  stripMaterialTag,
} from "@/lib/materials";
import {
  encodeCoverInNotes,
  getSafeCoverImageSrc,
  isMissingCoverColumnError,
} from "@/lib/book-covers";
import {
  encodeGradeLevelInNotes,
  isMissingGradeLevelColumnError,
  normalizeGradeLevel,
} from "@/lib/grade-levels";
import type { ActorInfo, Book, BookWithClassification, BookStatus } from "@/lib/types";

const supabase = createClient();

type BookInsert = Omit<Book, "id" | "created_at" | "updated_at">;
type BookUpdate = Partial<Omit<Book, "id" | "created_at" | "updated_at">>;

// ── Read ──────────────────────────────────────────────────────

export async function getBooks(): Promise<BookWithClassification[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .order("title");

  if (error) throw error;
  return (data ?? []).map((b: BookWithClassification) => normalizeBookMaterial(b));
}

export async function getBookById(id: string): Promise<BookWithClassification | null> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data ? normalizeBookMaterial(data as BookWithClassification) : null;
}

export async function getBookByAccessionNumber(accessionNumber: string): Promise<BookWithClassification | null> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .eq("accession_number", accessionNumber)
    .single();

  if (error) throw error;
  return data ? normalizeBookMaterial(data as BookWithClassification) : null;
}

export async function searchBooks(query: string): Promise<BookWithClassification[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .or(`title.ilike.%${query}%,author.ilike.%${query}%,accession_number.ilike.%${query}%`)
    .order("title");

  if (error) throw error;
  return (data ?? []).map((b: BookWithClassification) => normalizeBookMaterial(b));
}

export async function getBooksByClassification(classificationId: string): Promise<BookWithClassification[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .eq("classification_id", classificationId)
    .order("title");

  if (error) throw error;
  return (data ?? []).map((b: BookWithClassification) => normalizeBookMaterial(b));
}

export async function getAvailableBooks(): Promise<BookWithClassification[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .eq("status", "Available")
    .eq("is_library_use_only", false)
    .order("title");

  if (error) throw error;
  return (data ?? []).map((b: BookWithClassification) => normalizeBookMaterial(b));
}

export async function getBorrowableBooks(): Promise<BookWithClassification[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .eq("status", "Available")
    .eq("is_library_use_only", false)
    .order("title");

  if (error) throw error;
  return (data ?? []).map((b: BookWithClassification) => normalizeBookMaterial(b));
}

export async function getLibraryUseOnlyBooks(): Promise<BookWithClassification[]> {
  const { data, error } = await supabase
    .from("books")
    .select("*, classifications(id, name)")
    .eq("is_library_use_only", true)
    .order("title");

  if (error) throw error;
  return (data ?? []).map((b: BookWithClassification) => normalizeBookMaterial(b));
}

// ── Write ──────────────────────────────────────────────────────

function buildFallbackNotes(
  materialType: ReturnType<typeof normalizeMaterialType>,
  useMaterialTag: boolean,
  coverUrl: string | null,
  useCoverTag: boolean,
  gradeLevel: string | null,
  useGradeTag: boolean,
  cleanNotes: string | null
): string | null {
  let combined = cleanNotes;
  if (useGradeTag && gradeLevel) {
    combined = encodeGradeLevelInNotes(gradeLevel, combined);
  }
  if (useCoverTag && coverUrl) {
    combined = encodeCoverInNotes(coverUrl, combined);
  }
  if (useMaterialTag && materialType !== "Book") {
    combined = encodeMaterialInNotes(materialType, combined);
  }
  return combined;
}

export async function createBook(book: BookInsert, actor?: ActorInfo | null): Promise<Book> {
  const resolvedType = normalizeMaterialType(book.material_type);
  const cleanNotes = stripMaterialTag(book.notes);
  const safeCover = getSafeCoverImageSrc(book.cover_image_url);
  const safeGrade = normalizeGradeLevel(book.grade_level);

  let useMaterialFallback = false;
  let useCoverFallback = false;
  let useGradeFallback = false;

  const attemptInsert = async () => {
    const row: Record<string, unknown> = {
      ...book,
      material_type: useMaterialFallback ? "Non-Book" : resolvedType,
      notes: buildFallbackNotes(
        resolvedType,
        useMaterialFallback,
        safeCover,
        useCoverFallback,
        safeGrade,
        useGradeFallback,
        cleanNotes
      ),
    };
    if (useCoverFallback) {
      delete row.cover_image_url;
    } else if (safeCover !== null || book.cover_image_url !== undefined) {
      row.cover_image_url = safeCover;
    }
    if (useGradeFallback) {
      delete row.grade_level;
    } else if (safeGrade !== null || book.grade_level !== undefined) {
      row.grade_level = safeGrade;
    }
    return supabase.from("books").insert(row).select().single();
  };

  let { data, error } = await attemptInsert();
  for (let tries = 0; tries < 3 && error; tries++) {
    let changed = false;
    if (!useCoverFallback && isMissingCoverColumnError(error)) {
      useCoverFallback = true;
      changed = true;
    }
    if (!useGradeFallback && isMissingGradeLevelColumnError(error)) {
      useGradeFallback = true;
      changed = true;
    }
    if (!useMaterialFallback && isMaterialEnumError(error) && resolvedType !== "Book") {
      useMaterialFallback = true;
      changed = true;
    }
    if (!changed) break;
    const retry = await attemptInsert();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw error;

  const normalized = normalizeBookMaterial(data as Book);

  const resolved = actor ?? (await getCurrentActor().catch(() => null));
  await logActivity({
    action: "ADD",
    entity_type: "book",
    entity_id: normalized?.id ?? null,
    description: `Added ${resolvedType.toLowerCase()} "${book.title}" by ${book.author} (Accession #: ${book.accession_number}).`,
    metadata: {
      title: book.title,
      author: book.author,
      accession_number: book.accession_number,
      material_type: resolvedType,
      has_cover_image: Boolean(safeCover),
      grade_level: safeGrade,
    },
    actor: resolved,
  });

  return normalized;
}

export async function updateBook(id: string, updates: BookUpdate, actor?: ActorInfo | null): Promise<Book> {
  const serverNow = await ensureServerNow();

  // Always inspect current raw row when notes/material/cover may interact with fallback tags
  let existingRaw: Book | null = null;
  let existingRow: Book | null = null;
  try {
    const { data: current } = await supabase
      .from("books")
      .select("*")
      .eq("id", id)
      .single();
    if (current) {
      existingRaw = current as Book;
      existingRow = normalizeBookMaterial(existingRaw);
    }
  } catch {
    // proceed with provided updates
  }

  const nextMaterialType = updates.material_type
    ? normalizeMaterialType(updates.material_type)
    : existingRow
    ? normalizeMaterialType(existingRow.material_type)
    : "Book";

  const nextNotes =
    updates.notes !== undefined
      ? stripMaterialTag(updates.notes)
      : existingRow
      ? existingRow.notes
      : null;

  const nextCover =
    updates.cover_image_url !== undefined
      ? getSafeCoverImageSrc(updates.cover_image_url)
      : existingRow?.cover_image_url ?? null;

  const nextGrade =
    updates.grade_level !== undefined
      ? normalizeGradeLevel(updates.grade_level)
      : existingRow?.grade_level ?? null;

  const hadRawMaterialFallback =
    existingRaw?.material_type === "Non-Book" &&
    nextMaterialType !== "Book" &&
    nextMaterialType !== "Other Material";
  const hadRawCoverFallback =
    existingRaw !== null &&
    !("cover_image_url" in existingRaw);
  const hadRawGradeFallback =
    existingRaw !== null &&
    !("grade_level" in existingRaw);

  let useMaterialFallback = hadRawMaterialFallback && updates.material_type === undefined;
  let useCoverFallback = hadRawCoverFallback;
  let useGradeFallback = hadRawGradeFallback;

  const attemptUpdate = async () => {
    const payload: Record<string, unknown> = {
      ...updates,
      updated_at: serverNow.toISOString(),
    };

    if (updates.material_type !== undefined || useMaterialFallback) {
      payload.material_type = useMaterialFallback ? "Non-Book" : nextMaterialType;
    }

    if (useCoverFallback) {
      delete payload.cover_image_url;
    } else if (updates.cover_image_url !== undefined) {
      payload.cover_image_url = nextCover;
    }

    if (useGradeFallback) {
      delete payload.grade_level;
    } else if (updates.grade_level !== undefined) {
      payload.grade_level = nextGrade;
    }

    if (
      updates.notes !== undefined ||
      useMaterialFallback ||
      (useCoverFallback && updates.cover_image_url !== undefined) ||
      (useCoverFallback && nextCover) ||
      (useGradeFallback && updates.grade_level !== undefined) ||
      (useGradeFallback && nextGrade)
    ) {
      payload.notes = buildFallbackNotes(
        nextMaterialType,
        useMaterialFallback,
        nextCover,
        useCoverFallback,
        nextGrade,
        useGradeFallback,
        nextNotes
      );
    }

    return supabase
      .from("books")
      .update(payload)
      .eq("id", id)
      .select()
      .single();
  };

  let { data, error } = await attemptUpdate();
  for (let tries = 0; tries < 3 && error; tries++) {
    let changed = false;
    if (!useCoverFallback && isMissingCoverColumnError(error)) {
      useCoverFallback = true;
      changed = true;
    }
    if (!useGradeFallback && isMissingGradeLevelColumnError(error)) {
      useGradeFallback = true;
      changed = true;
    }
    if (!useMaterialFallback && isMaterialEnumError(error) && nextMaterialType !== "Book") {
      useMaterialFallback = true;
      changed = true;
    }
    if (!changed) break;
    const retry = await attemptUpdate();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw error;

  const normalized = normalizeBookMaterial(data as Book);

  const resolved = actor ?? (await getCurrentActor().catch(() => null));
  const changedKeys = Object.keys(updates).filter((k) => k !== "updated_at");
  const safeAuditUpdates: Record<string, unknown> = { ...updates };
  if ("cover_image_url" in safeAuditUpdates) {
    safeAuditUpdates.cover_image_url = nextCover ? "[cover image updated]" : null;
  }
  await logActivity({
    action: "EDIT",
    entity_type: "book",
    entity_id: id,
    description: `Edited ${normalized.material_type.toLowerCase()} "${normalized?.title ?? id}" (changed: ${changedKeys.join(", ") || "—"}).`,
    metadata: {
      changed_fields: changedKeys,
      updates: safeAuditUpdates,
      material_type: normalized.material_type,
    },
    actor: resolved,
  });

  return normalized;
}

export async function updateBookStatus(id: string, status: BookStatus): Promise<Book> {
  return updateBook(id, { status });
}

export async function updateBookNotes(id: string, notes: string): Promise<Book> {
  return updateBook(id, { notes });
}

export async function deleteBook(id: string, actor?: ActorInfo | null): Promise<void> {
  const resolved = actor ?? (await getCurrentActor().catch(() => null));

  // Snapshot the record first so it can be archived + restored later.
  let snapshot: Record<string, unknown> | null = null;
  try {
    const { data } = await supabase.from("books").select("*").eq("id", id).single();
    snapshot = data
      ? (normalizeBookMaterial(data as Book) as unknown as Record<string, unknown>)
      : null;
  } catch {
    snapshot = null;
  }

  const { error } = await supabase
    .from("books")
    .delete()
    .eq("id", id);

  if (error) throw error;

  await archiveRecord({
    entity_type: "book",
    entity_id: id,
    data: snapshot,
    actor: resolved,
  });

  await logActivity({
    action: "DELETE",
    entity_type: "book",
    entity_id: id,
    description: snapshot
      ? `Deleted ${String(snapshot.material_type ?? "book").toLowerCase()} "${String(snapshot.title ?? id)}" by ${String(snapshot.author ?? "unknown")} (moved to archive).`
      : `Deleted material ${id} (moved to archive).`,
    metadata: snapshot
      ? {
          title: snapshot.title,
          author: snapshot.author,
          accession_number: snapshot.accession_number,
          material_type: snapshot.material_type,
        }
      : null,
    actor: resolved,
  });
}

// ── Bulk ──────────────────────────────────────────────────────

export async function createBooks(books: BookInsert[]): Promise<Book[]> {
  const prepared = books.map((b) => ({
    ...b,
    material_type: normalizeMaterialType(b.material_type),
    notes: stripMaterialTag(b.notes),
  }));

  let { data, error } = await supabase
    .from("books")
    .insert(prepared)
    .select();

  if (error && isMaterialEnumError(error)) {
    const fallbackPrepared = prepared.map((b) =>
      b.material_type === "Book"
        ? b
        : {
            ...b,
            material_type: "Non-Book" as const,
            notes: encodeMaterialInNotes(b.material_type, b.notes),
          }
    );
    const retry = await supabase
      .from("books")
      .insert(fallbackPrepared)
      .select();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw error;
  return (data ?? []).map((b: Book) => normalizeBookMaterial(b));
}
