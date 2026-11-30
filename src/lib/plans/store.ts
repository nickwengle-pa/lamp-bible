import { env } from "cloudflare:workers";
import { applyPlanOps, emptyPlanProgress, normalizePlanProgress } from "./progress";
import { planStorageKey } from "./registry";
import { PlanDefinition, PlanProgress, PlanProgressOp } from "./types";

interface VesselKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

const memoryStore = new Map<string, string>();
const writeQueues = new Map<string, Promise<unknown>>();

function getKv(): VesselKV | null {
  const cfEnv = env as unknown as { VESSEL_NOTES?: VesselKV };
  return cfEnv?.VESSEL_NOTES ?? null;
}

function withSerializedWrite<T>(queueKey: string, fn: () => Promise<T>): Promise<T> {
  const prev = writeQueues.get(queueKey) || Promise.resolve();
  const run = prev.catch(() => {}).then(fn);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  writeQueues.set(queueKey, tail);
  // Drop the queue entry once idle so the map does not grow without limit.
  tail.then(() => {
    if (writeQueues.get(queueKey) === tail) writeQueues.delete(queueKey);
  });
  return run;
}

export async function readPlanProgress(
  def: PlanDefinition,
  userId: string,
  instance: string
): Promise<PlanProgress> {
  const key = planStorageKey(def, userId, instance);
  const kv = getKv();
  const raw = kv ? await kv.get(key) : memoryStore.get(key) ?? null;
  if (!raw) return emptyPlanProgress(def.id, instance);
  try {
    return normalizePlanProgress(JSON.parse(raw), def, instance);
  } catch {
    return emptyPlanProgress(def.id, instance);
  }
}

/**
 * Applies per-item ops on top of the latest stored record, so two quick taps or
 * two devices change only what each one touched.
 */
export async function applyPlanProgressOps(
  def: PlanDefinition,
  userId: string,
  instance: string,
  ops: PlanProgressOp[]
): Promise<PlanProgress> {
  const key = planStorageKey(def, userId, instance);
  return withSerializedWrite(key, async () => {
    const existing = await readPlanProgress(def, userId, instance);
    if (ops.length === 0) return existing;
    const updated: PlanProgress = {
      ...applyPlanOps(existing, ops),
      updatedAt: new Date().toISOString(),
    };
    // `litCandles` mirrors `markers` for Advent so an app tab opened before this
    // release can still read its candles.
    const stored =
      def.id === "advent" ? { ...updated, year: Number(instance), litCandles: updated.markers } : updated;
    const kv = getKv();
    const body = JSON.stringify(stored);
    if (kv) await kv.put(key, body);
    else memoryStore.set(key, body);
    return updated;
  });
}
