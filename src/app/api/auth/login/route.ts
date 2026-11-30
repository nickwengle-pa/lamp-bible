import { NextResponse } from "next/server";
import {
  authenticateUser,
  buildSessionCookie,
  createSessionToken,
} from "@/lib/auth";
import {
  checkRateLimit,
  clearRateLimit,
  clientIp,
  recordRateLimitHit,
} from "@/lib/rate-limit";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_EMAIL = 8;
const MAX_FAILS_PER_IP = 30;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
  };
  const email = (body.email || "").trim().toLowerCase();
  const emailKey = `login:email:${email}`;
  const ipKey = `login:ip:${clientIp(request)}`;

  const wait = Math.max(
    checkRateLimit(emailKey, MAX_FAILS_PER_EMAIL, WINDOW_MS),
    checkRateLimit(ipKey, MAX_FAILS_PER_IP, WINDOW_MS)
  );
  if (wait > 0) {
    return NextResponse.json(
      {
        error: `Too many sign-in attempts. Please wait ${Math.ceil(wait / 60)} minute(s) and try again.`,
      },
      { status: 429, headers: { "Retry-After": String(wait) } }
    );
  }

  try {
    const user = await authenticateUser(email, body.password || "");
    clearRateLimit(emailKey);
    const token = await createSessionToken(user.id);
    const res = NextResponse.json({ user });
    res.headers.set("Set-Cookie", buildSessionCookie(token, request));
    return res;
  } catch (err) {
    recordRateLimitHit(emailKey, WINDOW_MS);
    recordRateLimitHit(ipKey, WINDOW_MS);
    const message = err instanceof Error ? err.message : "Sign in failed";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
