import type { Book, BookWithClassification, MaterialType } from "@/lib/types";
import {
  extractCoverFromNotes,
  getSafeCoverImageSrc,
  stripCoverTag,
} from "@/lib/book-covers";
import {
  extractGradeLevelFromNotes,
  normalizeGradeLevel,
  stripGradeLevelTag,
} from "@/lib/grade-levels";

export const LIBRARY_MATERIAL_TYPES = [
  "Book",
  "Magazine",
  "Journal",
  "Newspaper",
  "Map",
  "Globe",
  "Thesis",
  "Other Material",
] as const;

export type LibraryMaterialType = (typeof LIBRARY_MATERIAL_TYPES)[number];

export interface MaterialTypeMeta {
  value: LibraryMaterialType;
  label: string;
  plural: string;
  creatorLabel: string;
  creatorPlaceholder: string;
  notesPlaceholder: string;
  badgeClass: string;
}

export const MATERIAL_TYPE_META: Record<LibraryMaterialType, MaterialTypeMeta> = {
  Book: {
    value: "Book",
    label: "Book",
    plural: "Books",
    creatorLabel: "Author",
    creatorPlaceholder: "e.g. Jose Rizal",
    notesPlaceholder: "Edition, ISBN, or condition notes...",
    badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  Magazine: {
    value: "Magazine",
    label: "Magazine",
    plural: "Magazines",
    creatorLabel: "Publisher / Editor",
    creatorPlaceholder: "e.g. National Geographic Society",
    notesPlaceholder: "Volume, Issue #, Publication Month/Year...",
    badgeClass: "bg-purple-50 text-purple-700 border border-purple-200",
  },
  Journal: {
    value: "Journal",
    label: "Journal",
    plural: "Journals",
    creatorLabel: "Publisher / Organization",
    creatorPlaceholder: "e.g. IEEE / Philippine Journal of Science",
    notesPlaceholder: "Volume, Issue, ISSN, Publication Year...",
    badgeClass: "bg-blue-50 text-blue-700 border border-blue-200",
  },
  Newspaper: {
    value: "Newspaper",
    label: "Newspaper",
    plural: "Newspapers",
    creatorLabel: "Publication / Publisher",
    creatorPlaceholder: "e.g. Philippine Daily Inquirer",
    notesPlaceholder: "Issue Date, Edition, Section...",
    badgeClass: "bg-slate-100 text-slate-700 border border-slate-300",
  },
  Map: {
    value: "Map",
    label: "Map",
    plural: "Maps",
    creatorLabel: "Cartographer / Publisher",
    creatorPlaceholder: "e.g. NAMRIA / National Geographic",
    notesPlaceholder: "Scale, Region, Year, Wall/Folded format...",
    badgeClass: "bg-cyan-50 text-cyan-800 border border-cyan-200",
  },
  Globe: {
    value: "Globe",
    label: "Globe",
    plural: "Globes",
    creatorLabel: "Manufacturer / Publisher",
    creatorPlaceholder: "e.g. Replogle Globes",
    notesPlaceholder: "Diameter, Type (Political/Physical), Stand & condition...",
    badgeClass: "bg-indigo-50 text-indigo-700 border border-indigo-200",
  },
  Thesis: {
    value: "Thesis",
    label: "Thesis",
    plural: "Theses",
    creatorLabel: "Researcher(s) / Author",
    creatorPlaceholder: "e.g. Dela Cruz, Juan M. et al.",
    notesPlaceholder: "Degree / Program, Academic Year, Adviser...",
    badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
  },
  "Other Material": {
    value: "Other Material",
    label: "Other Material",
    plural: "Other Materials",
    creatorLabel: "Creator / Source",
    creatorPlaceholder: "e.g. Department of Education",
    notesPlaceholder: "Format (DVD, Chart, Pamphlet, Kit, Audio) & details...",
    badgeClass: "bg-teal-50 text-teal-700 border border-teal-200",
  },
};

const MATERIAL_TAG_REGEX = /^\[Material:\s*([^\]]+)\]\s*/i;

export function normalizeMaterialType(
  raw: string | null | undefined
): LibraryMaterialType {
  const cleaned = (raw ?? "").trim().toLowerCase();
  switch (cleaned) {
    case "book":
    case "books":
      return "Book";
    case "magazine":
    case "magazines":
      return "Magazine";
    case "journal":
    case "journals":
      return "Journal";
    case "newspaper":
    case "newspapers":
      return "Newspaper";
    case "map":
    case "maps":
    case "atlas":
      return "Map";
    case "globe":
    case "globes":
      return "Globe";
    case "thesis":
    case "theses":
    case "dissertation":
      return "Thesis";
    case "other material":
    case "other materials":
    case "other":
    case "non-book":
    case "non book":
      return "Other Material";
    default:
      return "Book";
  }
}

export function getMaterialMeta(type: MaterialType | string | null | undefined): MaterialTypeMeta {
  return MATERIAL_TYPE_META[normalizeMaterialType(type)];
}

export function stripMaterialTag(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const withoutMaterial = notes.replace(MATERIAL_TAG_REGEX, "").trim();
  const withoutCover = stripCoverTag(withoutMaterial);
  return stripGradeLevelTag(withoutCover);
}

export function encodeMaterialInNotes(
  materialType: LibraryMaterialType,
  notes: string | null | undefined
): string | null {
  const cleanNotes = notes ? notes.replace(MATERIAL_TAG_REGEX, "").trim() : null;
  if (materialType === "Book") return cleanNotes && cleanNotes.length > 0 ? cleanNotes : null;
  return cleanNotes && cleanNotes.length > 0
    ? `[Material: ${materialType}] ${cleanNotes}`
    : `[Material: ${materialType}]`;
}

/**
 * Hydrates a raw book row from Supabase so both native enum/column values
 * and fallback-tagged notes rows present the exact material type, safe cover_image_url,
 * and clean user-facing notes everywhere in the app.
 */
export function normalizeBookMaterial<
  T extends Pick<Book, "material_type" | "notes"> & {
    cover_image_url?: string | null;
    grade_level?: string | null;
  }
>(row: T): T {
  if (!row) return row;

  const rawType = String(row.material_type ?? "Book");
  const rawNotes = typeof row.notes === "string" ? row.notes : null;
  const tagMatch = rawNotes ? rawNotes.match(MATERIAL_TAG_REGEX) : null;

  let resolvedType: LibraryMaterialType;
  if (rawType === "Non-Book" && tagMatch?.[1]) {
    resolvedType = normalizeMaterialType(tagMatch[1]);
  } else if (rawType === "Non-Book") {
    resolvedType = "Other Material";
  } else {
    resolvedType = normalizeMaterialType(rawType);
  }

  const nativeCover = getSafeCoverImageSrc(row.cover_image_url);
  const fallbackCover = extractCoverFromNotes(rawNotes);
  const nativeGrade = normalizeGradeLevel(row.grade_level);
  const fallbackGrade = extractGradeLevelFromNotes(rawNotes);

  return {
    ...row,
    material_type: resolvedType,
    cover_image_url: nativeCover ?? fallbackCover ?? null,
    grade_level: nativeGrade ?? fallbackGrade ?? null,
    notes: stripMaterialTag(rawNotes),
  };
}

export function normalizeBookWithClassification(
  row: BookWithClassification
): BookWithClassification {
  return normalizeBookMaterial(row);
}

export function isMaterialEnumError(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code ?? "");
  const msg = String(
    (error as { message?: unknown })?.message ??
      (error instanceof Error ? error.message : error ?? "")
  );
  return (
    code === "22P02" ||
    /invalid input value for enum\s+material_type/i.test(msg)
  );
}
