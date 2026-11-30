import { NextResponse } from "next/server";
import {
  buildClearSessionCookie,
  deleteOwnAccount,
  exportUserRecords,
  getSessionUser,
} from "@/lib/auth";

/** GET: download everything stored for the signed-in account as JSON. */
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  try {
    const records = await exportUserRecords(user.id);
    const body = JSON.stringify(
      { exportedAt: new Date().toISOString(), profile: user, records },
      null,
      2
    );
    return new Response(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="lamp-export-${new Date()
          .toISOString()
          .slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** DELETE: permanently delete the signed-in member's account and all their data. */
export async function DELETE(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { confirmEmail?: string };
  if ((body.confirmEmail || "").trim().toLowerCase() !== user.email) {
    return NextResponse.json(
      { error: "Type your account email to confirm." },
      { status: 400 }
    );
  }
  try {
    const removed = await deleteOwnAccount(user.id);
    if (!removed) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    const res = NextResponse.json({ ok: true });
    res.headers.set("Set-Cookie", buildClearSessionCookie(request));
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not delete account";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
