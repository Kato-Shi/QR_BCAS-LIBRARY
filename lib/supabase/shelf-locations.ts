import { createClient } from "@/utils/client";
import { logActivity, getCurrentActor } from "@/lib/supabase/activity-logs";
import { ensureServerNow } from "@/lib/server-clock";
import type {
  ActorInfo,
  ShelfLocationsConfig,
  ShelfSection,
  ShelfUnit,
} from "@/lib/types";

const supabase = createClient();

const SHELVES_LOCAL_KEY = "bcas_shelf_locations_v1";
const SHELVES_LOG_ENTITY_ID = "shelf_locations_config";

export const DEFAULT_SECTION_COUNT = 5;

export function createDefaultSections(count: number = DEFAULT_SECTION_COUNT): ShelfSection[] {
  const safeCount = Math.max(1, Math.min(20, Math.round(count)));
  return Array.from({ length: safeCount }, (_, i) => ({
    id: `sec-${i + 1}-${Math.random().toString(36).slice(2, 7)}`,
    name: `Section ${i + 1}`,
    subject: null,
  }));
}

export const DEFAULT_SHELF_UNITS: ShelfUnit[] = [
  {
    id: "shelf-standing-1",
    name: "Standing Shelf 1",
    description: "Main Library — 5 separated sections",
    sections: [
      { id: "shelf-1-sec-1", name: "Section 1", subject: "General & Reference" },
      { id: "shelf-1-sec-2", name: "Section 2", subject: "Science & Technology" },
      { id: "shelf-1-sec-3", name: "Section 3", subject: "Social Sciences" },
      { id: "shelf-1-sec-4", name: "Section 4", subject: "Literature & Humanities" },
      { id: "shelf-1-sec-5", name: "Section 5", subject: "Filipiniana & Theses" },
    ],
  },
];

/**
 * Formats the canonical reusable location string stored on `books.shelf_location`.
 * Example: "Standing Shelf 1 · Section 3"
 */
export function formatShelfLocationValue(shelfName: string, sectionName: string): string {
  const cleanShelf = shelfName.trim();
  const cleanSection = sectionName.trim();
  if (!cleanSection) return cleanShelf;
  if (!cleanShelf) return cleanSection;
  return `${cleanShelf} · ${cleanSection}`;
}

/**
 * Produces a flat ordered list of selectable shelf location options for dropdowns & filters.
 */
export interface ShelfLocationOption {
  value: string;
  shelfId: string;
  shelfName: string;
  sectionId: string;
  sectionName: string;
  subject: string | null;
  displayLabel: string;
}

export function flattenShelfLocationOptions(shelves: ShelfUnit[]): ShelfLocationOption[] {
  const options: ShelfLocationOption[] = [];
  for (const shelf of shelves) {
    for (const section of shelf.sections) {
      const value = formatShelfLocationValue(shelf.name, section.name);
      const subject = section.subject?.trim() || null;
      options.push({
        value,
        shelfId: shelf.id,
        shelfName: shelf.name,
        sectionId: section.id,
        sectionName: section.name,
        subject,
        displayLabel: subject ? `${section.name} — ${subject}` : section.name,
      });
    }
  }
  return options;
}

export function normalizeShelfUnits(raw: unknown): ShelfUnit[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_SHELF_UNITS.map((s) => ({
      ...s,
      sections: s.sections.map((sec) => ({ ...sec })),
    }));
  }

  const cleaned: ShelfUnit[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<ShelfUnit> | null;
    if (!item || typeof item !== "object") continue;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name) continue;

    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : `shelf-${i + 1}-${Date.now()}`;

    const description =
      typeof item.description === "string" && item.description.trim()
        ? item.description.trim()
        : null;

    const rawSections = Array.isArray(item.sections) ? item.sections : [];
    const sections: ShelfSection[] = [];
    for (let j = 0; j < rawSections.length; j++) {
      const sec = rawSections[j] as Partial<ShelfSection> | null;
      if (!sec || typeof sec !== "object") continue;
      const secName = typeof sec.name === "string" ? sec.name.trim() : "";
      if (!secName) continue;
      sections.push({
        id:
          typeof sec.id === "string" && sec.id.trim()
            ? sec.id.trim()
            : `${id}-sec-${j + 1}`,
        name: secName,
        subject:
          typeof sec.subject === "string" && sec.subject.trim()
            ? sec.subject.trim()
            : null,
      });
    }

    cleaned.push({
      id,
      name,
      description,
      sections:
        sections.length > 0
          ? sections
          : [{ id: `${id}-sec-1`, name: "Section 1", subject: null }],
    });
  }

  return cleaned;
}

function readLocalShelfLocations(): ShelfLocationsConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SHELVES_LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ShelfLocationsConfig>;
    if (!Array.isArray(parsed.shelves)) return null;
    return {
      id: parsed.id,
      shelves: normalizeShelfUnits(parsed.shelves),
      updatedAt: parsed.updatedAt,
      updatedBy: parsed.updatedBy ?? null,
    };
  } catch {
    return null;
  }
}

function writeLocalShelfLocations(config: ShelfLocationsConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SHELVES_LOCAL_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function getDefaultShelfLocationsConfig(): ShelfLocationsConfig {
  return {
    shelves: DEFAULT_SHELF_UNITS.map((s) => ({
      ...s,
      sections: s.sections.map((sec) => ({ ...sec })),
    })),
  };
}

/**
 * Loads reusable library shelves & sections from Supabase (primary `shelf_locations`
 * table -> shared `activity_logs` snapshot -> localStorage -> default starter shelf).
 */
export async function getShelfLocationsConfig(): Promise<ShelfLocationsConfig> {
  // 1. Primary: dedicated shelf_locations table (migration 011)
  try {
    const { data, error } = await supabase
      .from("shelf_locations")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data && Array.isArray(data.shelves)) {
      const config: ShelfLocationsConfig = {
        id: data.id,
        shelves: normalizeShelfUnits(data.shelves),
        updatedAt: data.updated_at ?? data.created_at,
        updatedBy: data.updated_by ?? null,
      };
      writeLocalShelfLocations(config);
      return config;
    }
  } catch {
    // Table may not be migrated yet — try activity_logs fallback below
  }

  // 2. Fallback: shared snapshot persisted in activity_logs metadata
  try {
    const { data, error } = await supabase
      .from("activity_logs")
      .select("id, metadata, staff_name, created_at")
      .eq("entity_id", SHELVES_LOG_ENTITY_ID)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data?.metadata && typeof data.metadata === "object") {
      const meta = data.metadata as { shelves?: unknown };
      if (Array.isArray(meta.shelves)) {
        const config: ShelfLocationsConfig = {
          id: data.id,
          shelves: normalizeShelfUnits(meta.shelves),
          updatedAt: data.created_at,
          updatedBy: data.staff_name ?? null,
        };
        writeLocalShelfLocations(config);
        return config;
      }
    }
  } catch {
    // Fall through to local cache or starter default
  }

  return readLocalShelfLocations() ?? getDefaultShelfLocationsConfig();
}

export async function getShelfUnits(): Promise<ShelfUnit[]> {
  const config = await getShelfLocationsConfig();
  return config.shelves;
}

/**
 * Persists the updated shelf configuration to Supabase (with zero-migration fallback)
 * and writes an audit entry in activity_logs.
 */
export async function saveShelfLocationsConfig(
  shelvesInput: ShelfUnit[],
  actor?: ActorInfo | null
): Promise<ShelfLocationsConfig> {
  const [resolved, serverNow] = await Promise.all([
    actor ? Promise.resolve(actor) : getCurrentActor().catch(() => null),
    ensureServerNow(true),
  ]);

  const shelves = normalizeShelfUnits(shelvesInput);
  const updatedBy = resolved ? `${resolved.name} (${resolved.role})` : "Library Staff";
  let savedId: string | undefined;

  // 1. Primary: dedicated shelf_locations table
  try {
    const { data: existing } = await supabase
      .from("shelf_locations")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      const { data, error } = await supabase
        .from("shelf_locations")
        .update({
          shelves,
          updated_by: updatedBy,
          updated_at: serverNow.toISOString(),
        })
        .eq("id", existing.id)
        .select("id")
        .single();
      if (!error && data) savedId = data.id;
    } else {
      const { data, error } = await supabase
        .from("shelf_locations")
        .insert({
          shelves,
          updated_by: updatedBy,
          updated_at: serverNow.toISOString(),
        })
        .select("id")
        .single();
      if (!error && data) savedId = data.id;
    }
  } catch {
    // Migration 011 not applied yet — persisted via activity_logs below
  }

  const totalSections = shelves.reduce((sum, s) => sum + s.sections.length, 0);

  // 2. Always write audit log entry (also serves as cross-device Supabase storage pre-migration)
  await logActivity({
    action: "EDIT",
    entity_type: "book",
    entity_id: SHELVES_LOG_ENTITY_ID,
    description: `Updated library shelf locations (${shelves.length} shelf${shelves.length === 1 ? "" : " units"}, ${totalSections} section${totalSections === 1 ? "" : "s"}).`,
    metadata: { shelves },
    actor: resolved,
  });

  const saved: ShelfLocationsConfig = {
    id: savedId,
    shelves,
    updatedAt: serverNow.toISOString(),
    updatedBy,
  };
  writeLocalShelfLocations(saved);
  return saved;
}

/**
 * When a shelf or section is renamed in Settings, optionally updates existing books
 * whose `shelf_location` matched the old formatted label so catalog records stay in sync.
 */
export async function renameBookShelfLocations(
  renames: Array<{ from: string; to: string }>
): Promise<number> {
  const valid = renames.filter(
    (r) => r.from.trim() && r.to.trim() && r.from.trim() !== r.to.trim()
  );
  if (valid.length === 0) return 0;

  let updatedCount = 0;
  for (const { from, to } of valid) {
    try {
      const { data, error } = await supabase
        .from("books")
        .update({ shelf_location: to })
        .eq("shelf_location", from)
        .select("id");
      if (!error && Array.isArray(data)) {
        updatedCount += data.length;
      }
    } catch {
      // ignore individual update errors
    }
  }
  return updatedCount;
}
