/**
 * Compatibility shim for app tabs opened before reading plans moved to
 * /api/plans/[planId]. Reads and writes the same Advent record through the
 * shared plan store. New code should call /api/plans/advent.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { sanitizePlanOps } from "@/lib/plans/progress";
import { ADVENT_PLAN } from "@/lib/plans/registry";
import { applyPlanProgressOps, readPlanProgress } from "@/lib/plans/store";
import { PlanProgress, PlanProgressOp } from "@/lib/plans/types";

function toLegacy(p: PlanProgress) {
  return {
    year: Number(p.instance),
    litCandles: p.markers,
    completedDays: p.completedDays,
    reflections: p.reflections,
    updatedAt: p.updatedAt,
  };
}

function yearFrom(raw: unknown): string {
  return ADVENT_PLAN.normalizeInstance(raw == null ? null : String(raw)) || ADVENT_PLAN.defaultInstance();
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    const year = yearFrom(new URL(request.url).searchParams.get("year"));
    const progress = await readPlanProgress(ADVENT_PLAN, user.id, year);
    return NextResponse.json({ progress: toLegacy(progress) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load Advent progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    const body = (await request.json().catch(() => ({}))) as {
      year?: number;
      litCandles?: unknown;
      completedDays?: unknown;
      reflectionUpdate?: { dayId?: unknown; text?: unknown };
    };
    const year = yearFrom(body.year);
    const current = await readPlanProgress(ADVENT_PLAN, user.id, year);
    const ops: PlanProgressOp[] = [];
    // Old clients send whole arrays: turn them into per-item ops against the stored record.
    if (Array.isArray(body.litCandles)) {
      const next = new Set(body.litCandles.filter((c): c is string => typeof c === "string"));
      for (const id of ADVENT_PLAN.markerIds) {
        if (next.has(id) !== current.markers.includes(id)) ops.push({ op: "setMarker", markerId: id, on: next.has(id) });
      }
    }
    if (Array.isArray(body.completedDays)) {
      const next = new Set(body.completedDays.filter((d): d is string => typeof d === "string"));
      for (const id of ADVENT_PLAN.dayIds) {
        if (next.has(id) !== current.completedDays.includes(id)) {
          ops.push({ op: "setDayComplete", dayId: id, completed: next.has(id) });
        }
      }
    }
    if (body.reflectionUpdate && typeof body.reflectionUpdate.dayId === "string") {
      ops.push({
        op: "setReflection",
        dayId: body.reflectionUpdate.dayId,
        text: typeof body.reflectionUpdate.text === "string" ? body.reflectionUpdate.text : "",
      });
    }
    const saved = await applyPlanProgressOps(ADVENT_PLAN, user.id, year, sanitizePlanOps(ops, ADVENT_PLAN));
    return NextResponse.json({ progress: toLegacy(saved) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save Advent progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
