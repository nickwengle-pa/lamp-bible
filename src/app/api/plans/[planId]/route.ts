import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { sanitizePlanOps } from "@/lib/plans/progress";
import { getPlanDefinition } from "@/lib/plans/registry";
import { applyPlanProgressOps, readPlanProgress } from "@/lib/plans/store";
import { MAX_OPS_PER_REQUEST } from "@/lib/plans/types";

type RouteContext = { params: Promise<{ planId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }
    const { planId } = await context.params;
    const def = getPlanDefinition(planId);
    if (!def) {
      return NextResponse.json({ error: "Unknown reading plan." }, { status: 404 });
    }
    const { searchParams } = new URL(request.url);
    const instance =
      def.normalizeInstance(searchParams.get("instance")) || def.defaultInstance();
    const progress = await readPlanProgress(def, user.id, instance);
    return NextResponse.json({ progress });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load plan progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }
    const { planId } = await context.params;
    const def = getPlanDefinition(planId);
    if (!def) {
      return NextResponse.json({ error: "Unknown reading plan." }, { status: 404 });
    }
    const body = (await request.json().catch(() => null)) as {
      instance?: string;
      ops?: unknown;
    } | null;
    const instance = def.normalizeInstance(body?.instance);
    if (!instance) {
      return NextResponse.json({ error: "Missing or invalid plan instance." }, { status: 400 });
    }
    if (Array.isArray(body?.ops) && body.ops.length > MAX_OPS_PER_REQUEST) {
      return NextResponse.json({ error: "Too many changes in one request." }, { status: 400 });
    }
    const ops = sanitizePlanOps(body?.ops, def);
    const progress = await applyPlanProgressOps(def, user.id, instance, ops);
    return NextResponse.json({ progress });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save plan progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
