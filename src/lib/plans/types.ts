/**
 * Shared reading-plan model. Advent is the first plan; day-by-day plans such as
 * Resilience Reset plug into the same progress store, API and client hook.
 */

export interface PlanProgress {
  planId: string;
  /** Which run of the plan this is: a year for seasonal plans, a start date for self-paced ones. */
  instance: string;
  completedDays: string[];
  /** dayId -> the reader's own journal text */
  reflections: Record<string, string>;
  /** Plan-specific on/off markers (Advent: the lit candles). */
  markers: string[];
  /** dayId -> id of the Study Library note saved from that day, so re-saving updates it. */
  libraryNotes: Record<string, string>;
  /**
   * Plan-specific short text values (Resilience Reset: start date, who you
   * prayed for, what you're thankful for, which challenge you picked).
   */
  fields: Record<string, string>;
  updatedAt: string;
}

export type PlanProgressOp =
  | { op: "setDayComplete"; dayId: string; completed: boolean }
  | { op: "setMarker"; markerId: string; on: boolean }
  | { op: "setReflection"; dayId: string; text: string }
  | { op: "setLibraryNote"; dayId: string; noteId: string | null }
  | { op: "setField"; key: string; value: string }
  /** Clears this run of the plan back to empty (Restart from Day 1). */
  | { op: "resetAll" };

export interface PlanDefinition {
  id: string;
  title: string;
  description: string;
  /** Every day id the plan can ever use (validated on the server). */
  dayIds: readonly string[];
  /** Every marker id the plan accepts (empty when the plan has none). */
  markerIds: readonly string[];
  /** Validates and normalizes an instance string, or returns null. */
  normalizeInstance: (raw: string | null | undefined) => string | null;
  /** The instance to show by default for "now". */
  defaultInstance: (now?: Date) => string;
  /**
   * Optional KV key override. Advent keeps its original key so no saved data moves.
   */
  storageKey?: (userId: string, instance: string) => string;
  /**
   * Checks one `fields` entry (already trimmed). Returns the value to store,
   * "" to clear a known key, or null to reject it. Plans without this accept no fields.
   */
  cleanField?: (key: string, value: string) => string | null;
}

export const MAX_REFLECTION_CHARS = 4000;
export const MAX_OPS_PER_REQUEST = 50;
export const MAX_FIELD_CHARS = 200;
