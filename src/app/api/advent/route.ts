import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getSessionUser } from "@/lib/auth";
import { AdventCandleId, AdventProgress } from "@/lib/types";

interface VesselKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

const VALID_CANDLES = new Set<AdventCandleId>([
  "hope",
  "peace",
  "joy",
  "love",
  "christ",
]);

const memoryAdventByKey = new Map<string, AdventProgress>();
const writeQueues = new Map<string, Promise<unknown>>();

function withSerializedWrite<T>(queueKey: string, fn: () => Promise<T>): Promise<T> {
  const prev = writeQueues.get(queueKey) || Promise.resolve();
  const run = prev.catch(() => {}).then(fn);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  writeQueues.set(queueKey, tail);
  return run;
}

function getKv(): VesselKV | null {
  const cfEnv = env as unknown as { VESSEL_NOTES?: VesselKV };
  return cfEnv?.VESSEL_NOTES ?? null;
}

function adventKey(userId: string, year: number): string {
  return `lamp_u_${userId}_advent_${year}_v1`;
}

function defaultProgress(year: number): AdventProgress {
  return {
    year,
    litCandles: [],
    completedDays: [],
    reflections: {},
    updatedAt: new Date().toISOString(),
  };
}

async function readAdventProgress(
  userId: string,
  year: number
): Promise<AdventProgress> {
  const key = adventKey(userId, year);
  const kv = getKv();
  if (kv) {
    const raw = await kv.get(key);
    if (!raw) return defaultProgress(year);
    try {
      const parsed = JSON.parse(raw) as Partial<AdventProgress>;
      return {
        year,
        litCandles: Array.isArray(parsed.litCandles)
          ? parsed.litCandles.filter((c): c is AdventCandleId =>
              VALID_CANDLES.has(c as AdventCandleId)
            )
          : [],
        completedDays: Array.isArray(parsed.completedDays)
          ? parsed.completedDays.filter((d): d is string => typeof d === "string")
          : [],
        reflections:
          parsed.reflections && typeof parsed.reflections === "object"
            ? parsed.reflections
            : {},
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {
      return defaultProgress(year);
    }
  }
  return memoryAdventByKey.get(key) || defaultProgress(year);
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const rawYear = Number(searchParams.get("year"));
    const year =
      Number.isFinite(rawYear) && rawYear >= 2024 && rawYear <= 2100
        ? Math.floor(rawYear)
        : new Date().getFullYear();

    const progress = await readAdventProgress(user.id, year);
    return NextResponse.json({ progress });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load Advent progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      year?: number;
      litCandles?: AdventCandleId[];
      completedDays?: string[];
      reflectionUpdate?: { dayId: string; text: string };
    };

    const year =
      typeof body.year === "number" && body.year >= 2024 && body.year <= 2100
        ? Math.floor(body.year)
        : new Date().getFullYear();

    const key = adventKey(user.id, year);

    const saved = await withSerializedWrite(key, async () => {
      const existing = await readAdventProgress(user.id, year);

      const nextCandles = Array.isArray(body.litCandles)
        ? Array.from(
            new Set(
              body.litCandles.filter((c): c is AdventCandleId =>
                VALID_CANDLES.has(c)
              )
            )
          )
        : existing.litCandles;

      const nextDays = Array.isArray(body.completedDays)
        ? Array.from(
            new Set(
              body.completedDays
                .filter((d): d is string => typeof d === "string" && d.length <= 32)
                .slice(0, 40)
            )
          )
        : existing.completedDays;

      const nextReflections = { ...existing.reflections };
      if (
        body.reflectionUpdate &&
        typeof body.reflectionUpdate.dayId === "string" &&
        body.reflectionUpdate.dayId.length <= 32
      ) {
        const cleaned = (body.reflectionUpdate.text || "").trim().slice(0, 4000);
        if (cleaned) {
          nextReflections[body.reflectionUpdate.dayId] = cleaned;
        } else {
          delete nextReflections[body.reflectionUpdate.dayId];
        }
      }

      const updated: AdventProgress = {
        year,
        litCandles: nextCandles,
        completedDays: nextDays,
        reflections: nextReflections,
        updatedAt: new Date().toISOString(),
      };

      const kv = getKv();
      if (kv) {
        await kv.put(key, JSON.stringify(updated));
      } else {
        memoryAdventByKey.set(key, updated);
      }
      return updated;
    });

    return NextResponse.json({ progress: saved });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save Advent progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
