import { NextResponse } from "next/server";
import { getGoogleOAuthConfig } from "@/lib/auth";

export const OAUTH_STATE_COOKIE = "lamp_google_oauth_state";

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Starts Google sign-in. The sign-in screen POSTs a form so the invite code and
 * Owner Setup Key travel in the request body, not in a URL that browser history
 * and logs keep. GET still works for a plain sign-in with no codes.
 */
export async function POST(request: Request) {
  let inviteCode = "";
  let ownerSetupKey = "";
  try {
    const form = await request.formData();
    inviteCode = String(form.get("inviteCode") || "").trim();
    ownerSetupKey = String(form.get("ownerSetupKey") || "").trim();
  } catch {
    // empty or non-form body: plain sign-in
  }
  return startGoogleSignIn(request, inviteCode, ownerSetupKey, 303);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  // The Owner Setup Key is accepted only by POST.
  const inviteCode = url.searchParams.get("inviteCode")?.trim() || "";
  return startGoogleSignIn(request, inviteCode, "", 307);
}

function startGoogleSignIn(
  request: Request,
  inviteCode: string,
  ownerSetupKey: string,
  status: 303 | 307
) {
  const cfg = getGoogleOAuthConfig();
  const url = new URL(request.url);
  const origin = url.origin;

  if (!cfg) {
    return NextResponse.redirect(`${origin}/?authError=not_configured`, 303);
  }

  const nonceBytes = new Uint8Array(24);
  crypto.getRandomValues(nonceBytes);
  const nonce = toHex(nonceBytes);

  // Store nonce + optional invite/setup key in a short-lived HttpOnly cookie
  const stateCookiePayload = JSON.stringify({
    nonce,
    inviteCode,
    ownerSetupKey,
  });
  const encodedCookie = btoa(
    String.fromCharCode(...new TextEncoder().encode(stateCookiePayload))
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const redirectUri = `${origin}/api/auth/google/callback`;
  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", cfg.clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", nonce);
  googleAuthUrl.searchParams.set("prompt", "select_account");

  const isHttps = request.url.startsWith("https://");
  const cookie = [
    `${OAUTH_STATE_COOKIE}=${encodedCookie}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=600",
    ...(isHttps ? ["Secure"] : []),
  ].join("; ");

  const res = NextResponse.redirect(googleAuthUrl.toString(), status);
  res.headers.set("Set-Cookie", cookie);
  return res;
}
