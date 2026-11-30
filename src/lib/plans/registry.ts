import {
  ADVENT_ALL_DAY_IDS,
  ADVENT_CANDLE_IDS,
  resolveActiveAdventYear,
} from "@/lib/advent-data";
import {
  RESILIENCE_DAY_IDS,
  RESILIENCE_MARKER_IDS,
  cleanResilienceField,
} from "@/lib/resilience-data";
import { PlanDefinition } from "./types";

function yearInstance(raw: string | null | undefined): string | null {
  if (!raw || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return year >= 2024 && year <= 2100 ? String(year) : null;
}

export const ADVENT_PLAN: PlanDefinition = {
  id: "advent",
  title: "Advent Wreath & Path",
  description:
    "Light the candles and walk a daily reading from the First Sunday of Advent to Christmas Day.",
  dayIds: ADVENT_ALL_DAY_IDS,
  markerIds: ADVENT_CANDLE_IDS,
  normalizeInstance: yearInstance,
  defaultInstance: (now = new Date()) => String(resolveActiveAdventYear(now)),
  // Original Advent key: existing saved progress is read and written in place.
  storageKey: (userId, instance) => `lamp_u_${userId}_advent_${instance}_v1`,
};

/**
 * Self-paced: each person has one run, which starts when they press Start Day 1
 * (saved as the "start" field) and is cleared by Restart.
 */
export const RESILIENCE_PLAN: PlanDefinition = {
  id: "resilience-reset",
  title: "Resilience Reset",
  description:
    "31 days of a Psalm and a Proverb, with prayer, thanks, and a daily challenge.",
  dayIds: RESILIENCE_DAY_IDS,
  markerIds: RESILIENCE_MARKER_IDS,
  normalizeInstance: (raw) => (raw === "main" ? "main" : null),
  defaultInstance: () => "main",
  cleanField: cleanResilienceField,
};

export const PLAN_DEFINITIONS: Record<string, PlanDefinition> = {
  [ADVENT_PLAN.id]: ADVENT_PLAN,
  [RESILIENCE_PLAN.id]: RESILIENCE_PLAN,
};

export function getPlanDefinition(planId: string): PlanDefinition | null {
  return Object.prototype.hasOwnProperty.call(PLAN_DEFINITIONS, planId)
    ? PLAN_DEFINITIONS[planId]
    : null;
}

export function planStorageKey(
  def: PlanDefinition,
  userId: string,
  instance: string
): string {
  return def.storageKey
    ? def.storageKey(userId, instance)
    : `lamp_u_${userId}_plan_${def.id}_${instance}_v1`;
}
