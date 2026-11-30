/**
 * Gemini Files API helpers for long sermon audio.
 * https://ai.google.dev/api/files
 */
const BASE = "https://generativelanguage.googleapis.com";

export interface GeminiUploadedFile {
  /** Resource name, e.g. "files/abc123" */
  name: string;
  uri: string;
  mimeType: string;
}

const FILE_NAME_RE = /^files\/[a-z0-9-]{1,80}$/;

export function isGeminiFileName(v: unknown): v is string {
  return typeof v === "string" && FILE_NAME_RE.test(v);
}

export function isGeminiFileUri(v: unknown): v is string {
  return typeof v === "string" && v.startsWith(`${BASE}/v1beta/files/`) && v.length < 300;
}

export async function uploadAudioToGeminiFiles(
  audioBytes: ArrayBuffer,
  mimeType: string,
  apiKey: string
): Promise<GeminiUploadedFile> {
  const cleanMime = mimeType.split(";")[0] || "audio/webm";
  const res = await fetch(`${BASE}/upload/v1beta/files?uploadType=media`, {
    method: "POST",
    headers: {
      "Content-Type": cleanMime,
      "X-Goog-Upload-Protocol": "raw",
      "x-goog-api-key": apiKey,
    },
    body: audioBytes,
  });
  const json = (await res.json().catch(() => null)) as {
    file?: { name?: string; uri?: string; mimeType?: string };
    error?: { message?: string };
  } | null;
  if (!res.ok || !json?.file?.uri || !json.file.name) {
    throw new Error(
      json?.error?.message ||
        `Could not upload sermon audio to Gemini (${res.status}).`
    );
  }
  return {
    name: json.file.name,
    uri: json.file.uri,
    mimeType: json.file.mimeType || cleanMime,
  };
}

/**
 * Large uploads stay in PROCESSING for a while; using them before they are
 * ACTIVE makes the generate call fail. Polls until ACTIVE (or gives up).
 */
export async function waitForGeminiFileActive(
  fileName: string,
  apiKey: string,
  timeoutMs = 90000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let delay = 1500;
  for (;;) {
    const res = await fetch(`${BASE}/v1beta/${fileName}`, {
      headers: { "x-goog-api-key": apiKey },
    });
    const json = (await res.json().catch(() => null)) as {
      state?: string;
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      throw new Error(json?.error?.message || `Could not check the uploaded audio (${res.status}).`);
    }
    if (json?.state === "ACTIVE" || !json?.state) return;
    if (json.state === "FAILED") {
      throw new Error("Gemini could not process this audio file. Try a different format (MP3 or M4A).");
    }
    if (Date.now() + delay > deadline) {
      throw new Error("The sermon audio is still processing. Please try again in a minute.");
    }
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(delay * 1.5, 6000);
  }
}

/** Best effort: uploaded audio would otherwise sit in Google's storage for 48 hours. */
export async function deleteGeminiFile(fileName: string, apiKey: string): Promise<void> {
  try {
    await fetch(`${BASE}/v1beta/${fileName}`, {
      method: "DELETE",
      headers: { "x-goog-api-key": apiKey },
    });
  } catch {
    // ignore
  }
}
