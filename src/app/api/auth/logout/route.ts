import { NextResponse } from "next/server";
import { buildClearSessionCookie, getSessionUser, revokeAllSessions } from "@/lib/auth";

/** Signs out this device. With ?all=1, signs out every device for this account. */
export async function POST(request: Request) {
  const everywhere = new URL(request.url).searchParams.get("all") === "1";
  if (everywhere) {
    const user = await getSessionUser(request);
    if (user) await revokeAllSessions(user.id);
  }
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", buildClearSessionCookie(request));
  return res;
}
