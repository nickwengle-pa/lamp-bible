/**
 * Sign-in error codes passed back to the sign-in screen in ?authError=.
 * Only these known codes are shown, so a crafted link cannot put arbitrary
 * text on the sign-in screen.
 */
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  not_configured: "Google Sign-In is not configured on this server yet.",
  cancelled: "Google sign-in was cancelled or denied.",
  expired: "Your Google sign-in session expired. Please try again.",
  invalid_state: "Invalid sign-in state. Please try again.",
  security: "Security check failed for Google sign-in. Please try again.",
  google_verify: "Could not verify your Google sign-in. Please try again.",
  unverified_email: "Your Google account must have a verified email address to sign in.",
  google_mismatch: "This email is already linked to a different Google account.",
  invite_required:
    "An invite code is required to join. Enter the invite code before choosing Continue with Google.",
  owner_key_required:
    "A valid Owner Setup Key is required to set up the first Owner account.",
  owner_key_missing:
    "Existing library data was found. Add OWNER_SETUP_KEY to the Worker secrets before claiming the Owner account.",
  failed: "Google sign-in failed. Please try again.",
};

export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return AUTH_ERROR_MESSAGES[code] ?? AUTH_ERROR_MESSAGES.failed;
}
