/**
 * Grade / educational level taxonomy for Learning Resources,
 * display metadata, and zero-migration notes-tag fallback.
 */

export type GradeDivisionId =
  | "elementary"
  | "junior-high"
  | "senior-high"
  | "college"
  | "all-levels";

export interface GradeLevelGroup {
  id: GradeDivisionId;
  label: string;
  shortLabel: string;
  levels: readonly string[];
  badgeClass: string;
  accentClass: string;
}

export const GRADE_LEVEL_GROUPS: readonly GradeLevelGroup[] = [
  {
    id: "elementary",
    label: "Elementary",
    shortLabel: "Elem",
    levels: [
      "Kindergarten",
      "Grade 1",
      "Grade 2",
      "Grade 3",
      "Grade 4",
      "Grade 5",
      "Grade 6",
    ],
    badgeClass: "bg-sky-50 text-sky-700 border border-sky-200",
    accentClass: "text-sky-700 bg-sky-50 border-sky-200",
  },
  {
    id: "junior-high",
    label: "Junior High School",
    shortLabel: "JHS",
    levels: ["Grade 7", "Grade 8", "Grade 9", "Grade 10"],
    badgeClass: "bg-indigo-50 text-indigo-700 border border-indigo-200",
    accentClass: "text-indigo-700 bg-indigo-50 border-indigo-200",
  },
  {
    id: "senior-high",
    label: "Senior High School",
    shortLabel: "SHS",
    levels: ["Grade 11", "Grade 12"],
    badgeClass: "bg-violet-50 text-violet-700 border border-violet-200",
    accentClass: "text-violet-700 bg-violet-50 border-violet-200",
  },
  {
    id: "college",
    label: "College / Tertiary",
    shortLabel: "College",
    levels: ["College"],
    badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    accentClass: "text-emerald-700 bg-emerald-50 border-emerald-200",
  },
  {
    id: "all-levels",
    label: "Cross-Level Educational",
    shortLabel: "All Levels",
    levels: ["All Grade Levels"],
    badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
    accentClass: "text-amber-800 bg-amber-50 border-amber-200",
  },
] as const;

export const ALL_GRADE_LEVELS: readonly string[] = GRADE_LEVEL_GROUPS.flatMap(
  (g) => g.levels
);

const GRADE_TAG_REGEX = /\s*\[Grade:\s*([^\]]+)\]\s*/i;

export function normalizeGradeLevel(
  raw: string | null | undefined
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/[\r\n\]]+/g, " ").trim();
  if (!trimmed) return null;

  // Match canonical casing when possible
  const lower = trimmed.toLowerCase();
  const exact = ALL_GRADE_LEVELS.find((lvl) => lvl.toLowerCase() === lower);
  if (exact) return exact;

  // Normalize shorthand like "G7", "7", "Grade 07", "SHS", "JHS"
  const numMatch = lower.match(/^(?:g|gr\.?|grade\s*)?0?([1-9]|1[0-2])$/);
  if (numMatch?.[1]) {
    return `Grade ${numMatch[1]}`;
  }
  if (lower === "k" || lower === "kinder" || lower === "kindergarten") {
    return "Kindergarten";
  }

  return trimmed.slice(0, 64);
}

export function getGradeLevelGroup(
  gradeLevel: string | null | undefined
): GradeLevelGroup | null {
  const normalized = normalizeGradeLevel(gradeLevel);
  if (!normalized) return null;
  for (const group of GRADE_LEVEL_GROUPS) {
    if (group.levels.includes(normalized)) return group;
  }
  return GRADE_LEVEL_GROUPS[GRADE_LEVEL_GROUPS.length - 1];
}

export function getGradeLevelBadgeClass(
  gradeLevel: string | null | undefined
): string {
  const group = getGradeLevelGroup(gradeLevel);
  return group?.badgeClass ?? "bg-slate-100 text-slate-700 border border-slate-200";
}

export function getGradeLevelOrder(gradeLevel: string): number {
  const idx = ALL_GRADE_LEVELS.indexOf(gradeLevel);
  return idx >= 0 ? idx : ALL_GRADE_LEVELS.length + 1;
}

export function extractGradeLevelFromNotes(
  notes: string | null | undefined
): string | null {
  if (!notes) return null;
  const match = notes.match(GRADE_TAG_REGEX);
  if (!match?.[1]) return null;
  return normalizeGradeLevel(match[1]);
}

export function stripGradeLevelTag(
  notes: string | null | undefined
): string | null {
  if (!notes) return null;
  const cleaned = notes.replace(GRADE_TAG_REGEX, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function encodeGradeLevelInNotes(
  gradeLevel: string | null | undefined,
  notes: string | null | undefined
): string | null {
  const normalized = normalizeGradeLevel(gradeLevel);
  const cleanNotes = stripGradeLevelTag(notes);
  if (!normalized) return cleanNotes;
  return cleanNotes
    ? `${cleanNotes}\n[Grade: ${normalized}]`
    : `[Grade: ${normalized}]`;
}

export function isMissingGradeLevelColumnError(error: unknown): boolean {
  const code = String((error as { code?: unknown })?.code ?? "");
  const msg = String(
    (error as { message?: unknown })?.message ??
      (error instanceof Error ? error.message : error ?? "")
  );
  return (
    code === "PGRST204" ||
    code === "42703" ||
    /grade_level/i.test(msg)
  );
}
