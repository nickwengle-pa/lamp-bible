"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyPlanOps, emptyPlanProgress } from "./progress";
import { MAX_OPS_PER_REQUEST, PlanProgress, PlanProgressOp } from "./types";

export type PlanLoadStatus = "loading" | "ready" | "error";

interface QueuedChange {
  ops: PlanProgressOp[];
  resolve?: (saved: boolean) => void;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // Not JSON (for example a Cloudflare error page)
  }
  return `${fallback} (HTTP ${res.status})`;
}

/**
 * Loads and saves one run of a reading plan.
 *
 * - Nothing is written until the stored progress has loaded, so a failed load
 *   can never overwrite saved progress with an empty record.
 * - Changes are sent as per-item ops, one request at a time and in order, so
 *   quick taps cannot overtake each other.
 * - A failed save keeps the change on screen, reports `saveError`, and is
 *   re-sent by `retrySave()`.
 */
export function usePlanProgress(planId: string, instance: string) {
  const [progress, setProgress] = useState<PlanProgress>(() =>
    emptyPlanProgress(planId, instance)
  );
  const [status, setStatus] = useState<PlanLoadStatus>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const confirmedRef = useRef<PlanProgress>(emptyPlanProgress(planId, instance));
  const inFlightRef = useRef<PlanProgressOp[]>([]);
  const queueRef = useRef<QueuedChange[]>([]);
  const flushingRef = useRef(false);
  const generationRef = useRef(0);
  const statusRef = useRef<PlanLoadStatus>("loading");

  const recompute = useCallback(() => {
    const queued = queueRef.current.flatMap((c) => c.ops);
    setProgress(
      applyPlanOps(applyPlanOps(confirmedRef.current, inFlightRef.current), queued)
    );
  }, []);

  const load = useCallback(async () => {
    const generation = ++generationRef.current;
    statusRef.current = "loading";
    setStatus("loading");
    setLoadError(null);
    try {
      const res = await fetch(
        `/api/plans/${encodeURIComponent(planId)}?instance=${encodeURIComponent(instance)}`
      );
      if (!res.ok) throw new Error(await readErrorMessage(res, "Could not load your progress"));
      const data = (await res.json()) as { progress?: PlanProgress };
      if (generation !== generationRef.current) return;
      confirmedRef.current = data.progress || emptyPlanProgress(planId, instance);
      inFlightRef.current = [];
      recompute();
      statusRef.current = "ready";
      setStatus("ready");
    } catch (err) {
      if (generation !== generationRef.current) return;
      statusRef.current = "error";
      setStatus("error");
      setLoadError(err instanceof Error ? err.message : "Could not load your progress");
    }
  }, [planId, instance, recompute]);

  useEffect(() => {
    confirmedRef.current = emptyPlanProgress(planId, instance);
    inFlightRef.current = [];
    queueRef.current.forEach((c) => c.resolve?.(false));
    queueRef.current = [];
    setSaveError(null);
    setProgress(emptyPlanProgress(planId, instance));
    void load();
  }, [planId, instance, load]);

  const flush = useCallback(async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    setSaving(true);
    const generation = generationRef.current;
    try {
      while (queueRef.current.length > 0 && generation === generationRef.current) {
        const batch: QueuedChange[] = [];
        let opCount = 0;
        while (queueRef.current.length > 0) {
          const next = queueRef.current[0];
          if (batch.length > 0 && opCount + next.ops.length > MAX_OPS_PER_REQUEST) break;
          batch.push(queueRef.current.shift()!);
          opCount += next.ops.length;
        }
        const ops = batch.flatMap((c) => c.ops);
        inFlightRef.current = ops;
        try {
          const res = await fetch(`/api/plans/${encodeURIComponent(planId)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ instance, ops }),
          });
          if (!res.ok) throw new Error(await readErrorMessage(res, "Could not save"));
          const data = (await res.json()) as { progress?: PlanProgress };
          if (generation !== generationRef.current) return;
          if (data.progress) confirmedRef.current = data.progress;
          inFlightRef.current = [];
          recompute();
          setSaveError(null);
          batch.forEach((c) => c.resolve?.(true));
        } catch (err) {
          if (generation !== generationRef.current) return;
          // Keep the change on screen and queued so Retry can send it again.
          inFlightRef.current = [];
          queueRef.current = [{ ops }, ...queueRef.current];
          recompute();
          setSaveError(
            err instanceof Error && err.message !== "Failed to fetch"
              ? err.message
              : "You look offline. Your change is kept here until it saves."
          );
          batch.forEach((c) => c.resolve?.(false));
          break;
        }
      }
    } finally {
      flushingRef.current = false;
      setSaving(false);
    }
  }, [planId, instance, recompute]);

  /** Applies ops right away on screen and saves them. Resolves true once saved. */
  const apply = useCallback(
    (ops: PlanProgressOp[]): Promise<boolean> => {
      if (statusRef.current !== "ready" || ops.length === 0) return Promise.resolve(false);
      return new Promise<boolean>((resolve) => {
        queueRef.current.push({ ops, resolve });
        recompute();
        void flush();
      });
    },
    [flush, recompute]
  );

  const retrySave = useCallback(() => {
    setSaveError(null);
    void flush();
  }, [flush]);

  return {
    progress,
    status,
    loadError,
    saveError,
    saving,
    apply,
    retrySave,
    reload: load,
  };
}
