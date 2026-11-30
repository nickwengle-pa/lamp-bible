/**
 * Small in-memory limiter. Each Worker instance keeps its own counts, so this
 * slows down guessing without spending any KV writes. Pair it with a Cloudflare
 * rate-limiting rule on /api/auth/* for a limit shared across instances.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function sweep(now: number) {
  if (buckets.size < 5000) return;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

/** Returns seconds to wait when `key` has used up `limit` hits in `windowMs`, else 0. */
export function checkRateLimit(key: string, limit: number, windowMs: number): number {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) return 0;
  return b.count >= limit ? Math.ceil((b.resetAt - now) / 1000) : 0;
}

export function recordRateLimitHit(key: string, windowMs: number): void {
  const now = Date.now();
  sweep(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs });
  else b.count += 1;
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
