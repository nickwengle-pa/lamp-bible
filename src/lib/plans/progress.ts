import {
  MAX_FIELD_CHARS,
  MAX_REFLECTION_CHARS,
  PlanDefinition,
  PlanProgress,
  PlanProgressOp,
} from "./types";

export function emptyPlanProgress(planId: string, instance: string): PlanProgress {
  return {
    planId,
    instance,
    completedDays: [],
    reflections: {},
    markers: [],
    libraryNotes: {},
    fields: {},
    updatedAt: "",
  };
}

function cleanFieldValue(def: PlanDefinition, key: string, value: unknown): string | null {
  if (!def.cleanField || typeof value !== "string" || key.length > 64) return null;
  return def.cleanField(key, value.trim().slice(0, MAX_FIELD_CHARS));
}

function fieldRecord(value: unknown, def: PlanDefinition): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const clean = cleanFieldValue(def, k, v);
    if (clean) out[k] = clean;
  }
  return out;
}

function stringRecord(value: unknown, allowedKeys: Set<string>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (allowedKeys.has(k) && typeof v === "string" && v) out[k] = v;
  }
  return out;
}

/**
 * Turns whatever is stored (including the original Advent shape, which used
 * `litCandles` instead of `markers`) into a clean PlanProgress.
 */
export function normalizePlanProgress(
  raw: unknown,
  def: PlanDefinition,
  instance: string
): PlanProgress {
  const base = emptyPlanProgress(def.id, instance);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const dayIds = new Set(def.dayIds);
  const markerIds = new Set(def.markerIds);
  const rawMarkers = Array.isArray(r.markers)
    ? r.markers
    : Array.isArray(r.litCandles)
      ? r.litCandles
      : [];
  return {
    ...base,
    completedDays: Array.isArray(r.completedDays)
      ? Array.from(
          new Set(
            r.completedDays.filter(
              (d): d is string => typeof d === "string" && dayIds.has(d)
            )
          )
        )
      : [],
    markers: Array.from(
      new Set(
        rawMarkers.filter(
          (m): m is string => typeof m === "string" && markerIds.has(m)
        )
      )
    ),
    reflections: stringRecord(r.reflections, dayIds),
    libraryNotes: stringRecord(r.libraryNotes, dayIds),
    fields: fieldRecord(r.fields, def),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : "",
  };
}

/** Keeps only ops that are well formed and refer to ids this plan knows. */
export function sanitizePlanOps(raw: unknown, def: PlanDefinition): PlanProgressOp[] {
  if (!Array.isArray(raw)) return [];
  const dayIds = new Set(def.dayIds);
  const markerIds = new Set(def.markerIds);
  const out: PlanProgressOp[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    switch (o.op) {
      case "setDayComplete":
        if (typeof o.dayId === "string" && dayIds.has(o.dayId) && typeof o.completed === "boolean") {
          out.push({ op: "setDayComplete", dayId: o.dayId, completed: o.completed });
        }
        break;
      case "setMarker":
        if (typeof o.markerId === "string" && markerIds.has(o.markerId) && typeof o.on === "boolean") {
          out.push({ op: "setMarker", markerId: o.markerId, on: o.on });
        }
        break;
      case "setReflection":
        if (typeof o.dayId === "string" && dayIds.has(o.dayId) && typeof o.text === "string") {
          out.push({
            op: "setReflection",
            dayId: o.dayId,
            text: o.text.trim().slice(0, MAX_REFLECTION_CHARS),
          });
        }
        break;
      case "setLibraryNote":
        if (
          typeof o.dayId === "string" &&
          dayIds.has(o.dayId) &&
          (o.noteId === null || (typeof o.noteId === "string" && o.noteId.length <= 128))
        ) {
          out.push({ op: "setLibraryNote", dayId: o.dayId, noteId: o.noteId as string | null });
        }
        break;
      case "setField": {
        if (typeof o.key !== "string" || typeof o.value !== "string") break;
        // An empty value clears the field; the plan's check still has to know the key.
        const value = cleanFieldValue(def, o.key, o.value);
        if (value !== null) out.push({ op: "setField", key: o.key, value });
        break;
      }
      case "resetAll":
        out.push({ op: "resetAll" });
        break;
    }
  }
  return out;
}

/** Pure: applies ops in order. Used by the server and for optimistic updates on the client. */
export function applyPlanOps(progress: PlanProgress, ops: PlanProgressOp[]): PlanProgress {
  if (ops.length === 0) return progress;
  const completed = new Set(progress.completedDays);
  const markers = new Set(progress.markers);
  let reflections = { ...progress.reflections };
  let libraryNotes = { ...progress.libraryNotes };
  let fields = { ...(progress.fields || {}) };
  for (const op of ops) {
    switch (op.op) {
      case "setDayComplete":
        if (op.completed) completed.add(op.dayId);
        else completed.delete(op.dayId);
        break;
      case "setMarker":
        if (op.on) markers.add(op.markerId);
        else markers.delete(op.markerId);
        break;
      case "setReflection": {
        const text = op.text.trim();
        if (text) reflections[op.dayId] = text;
        else delete reflections[op.dayId];
        break;
      }
      case "setLibraryNote":
        if (op.noteId) libraryNotes[op.dayId] = op.noteId;
        else delete libraryNotes[op.dayId];
        break;
      case "setField":
        if (op.value) fields[op.key] = op.value;
        else delete fields[op.key];
        break;
      case "resetAll":
        completed.clear();
        markers.clear();
        reflections = {};
        libraryNotes = {};
        fields = {};
        break;
    }
  }
  return {
    ...progress,
    completedDays: Array.from(completed),
    markers: Array.from(markers),
    reflections,
    libraryNotes,
    fields,
  };
}
