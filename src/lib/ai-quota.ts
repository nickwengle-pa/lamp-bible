import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { UserProfile } from "./types";

interface QuotaKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

const DEFAULT_DAILY_LIMIT = 30;
const memoryCounts = new Map<string, number>();

function getKv(): QuotaKV | null {
  const cfEnv = env as unknown as { VESSEL_NOTES?: QuotaKV };
  return cfEnv?.VESSEL_NOTES ?? null;
}

function dailyLimit(): number {
  const cfEnv = env as unknown as Record<string, string | undefined>;
  const raw = Number(cfEnv?.AI_DAILY_LIMIT || process.env.AI_DAILY_LIMIT);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_DAILY_LIMIT;
}

/**
 * Per-member daily cap on AI requests that use the Owner's server Gemini key,
 * so one member (or one stolen account) cannot use up the shared free quota.
 * Members who add their own key in Settings, and the Owner, are not limited.
 * Set AI_DAILY_LIMIT in the Worker secrets to change the cap (default 30).
 *
 * Returns a 429 response when the member is over the limit, else null (and
 * counts this request).
 */
export async function enforceAiQuota(
  request: Request,
  user: UserProfile
): Promise<NextResponse | null> {
  if (user.role === "admin") return null;
  if (request.headers.get("x-gemini-api-key")?.trim()) return null;

  const day = new Date().toISOString().slice(0, 10);
  const key = `lamp_u_${user.id}_aiuse_${day}`;
  const limit = dailyLimit();
  const kv = getKv();
  const used = kv ? Number(await kv.get(key)) || 0 : memoryCounts.get(key) || 0;

  if (used >= limit) {
    return NextResponse.json(
      {
        error: `You've reached today's limit of ${limit} AI requests on the shared key. It resets at midnight UTC, or add your own free Gemini key in Settings.`,
        code: "daily_limit",
      },
      { status: 429 }
    );
  }

  if (kv) {
    // Expires on its own after two days, so old counters never pile up.
    await kv.put(key, String(used + 1), { expirationTtl: 60 * 60 * 48 });
  } else {
    memoryCounts.set(key, used + 1);
  }
  return null;
}
