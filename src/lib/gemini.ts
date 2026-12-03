import { env } from "cloudflare:workers";
import { getAppAiModel } from "./app-settings";

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
  fileData?: {
    mimeType?: string;
    fileUri: string;
  };
  videoMetadata?: {
    startOffset?: string;
    endOffset?: string;
    fps?: number;
  };
}

export interface GeminiRequestOptions {
  apiKey?: string;
  model?: string;
  systemInstruction?: string;
  parts: GeminiPart[];
  jsonMode?: boolean;
  temperature?: number;
  timeoutMs?: number;
  /** Cap on output tokens (keeps long answers from running past the timeout). */
  maxOutputTokens?: number;
  /** How many models to try in total (primary + fallbacks). Default: all. */
  maxAttempts?: number;
}

export function resolveApiKey(request: Request): string | null {
  const headerKey = request.headers.get("x-gemini-api-key")?.trim();
  if (headerKey) return headerKey;
  const cfEnv = env as unknown as Record<string, string | undefined>;
  const cfKey = cfEnv?.GEMINI_API_KEY?.trim();
  if (cfKey) return cfKey;
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey) return envKey;
  return null;
}

const DEPRECATED_MODELS = new Set([
  "gemini-3.8-pro",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
  "gemini-1.5-pro",
]);

export const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

/** The GEMINI_MODEL server secret, or the built-in default. */
export function serverDefaultModel(): string {
  const cfEnv = env as unknown as Record<string, string | undefined>;
  const envModel = cfEnv?.GEMINI_MODEL?.trim() || process.env.GEMINI_MODEL?.trim();
  if (envModel && !DEPRECATED_MODELS.has(envModel)) return envModel;
  return DEFAULT_GEMINI_MODEL;
}

/**
 * The model every AI request uses: the one the Owner picked in Settings
 * (stored server-side), else GEMINI_MODEL, else the built-in default.
 * Request headers are deliberately ignored, so no member can switch the
 * shared key onto a different (pricier, lower-quota) model.
 */
export async function resolveModel(_request?: Request): Promise<string> {
  const appModel = await getAppAiModel();
  if (appModel && !DEPRECATED_MODELS.has(appModel)) return appModel;
  return serverDefaultModel();
}

const FALLBACK_MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.5-flash",
];

/** Thrown when Gemini says the quota is used up (HTTP 429). */
export class GeminiQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiQuotaError";
  }
}

function isRetryableOverload(status: number, message: string): boolean {
  if (status === 503 || status === 500) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable") ||
    lower.includes("resource exhausted")
  );
}

export async function callGemini<T = string>(
  options: GeminiRequestOptions
): Promise<T> {
  const apiKey = options.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing Gemini API key. Open Settings (top right) and add your free Google AI Studio API key."
    );
  }

  const primaryModel = options.model || DEFAULT_GEMINI_MODEL;
  const candidates = [
    primaryModel,
    ...FALLBACK_MODELS.filter((m) => m !== primaryModel),
  ].slice(0, Math.max(1, options.maxAttempts ?? FALLBACK_MODELS.length + 1));

  const body: Record<string, unknown> = {
    contents: [
      {
        role: "user",
        parts: options.parts,
      },
    ],
    generationConfig: {
      temperature: options.temperature ?? 0.4,
      ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
      ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
    },
  };

  if (options.systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: options.systemInstruction }],
    };
  }

  const serializedBody = JSON.stringify(body);
  const perAttemptTimeout = options.timeoutMs ?? 25000;
  let lastError = "Gemini API request failed.";
  let payload: any = null;
  let quotaHits = 0;

  for (const model of candidates) {
    // Key goes in a header, not the URL, so it never lands in request logs.
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: serializedBody,
        signal: AbortSignal.timeout(perAttemptTimeout),
      });

      const json = (await response.json().catch(() => null)) as {
        error?: { message?: string };
        candidates?: any[];
        promptFeedback?: { blockReason?: string };
      } | null;

      if (response.ok) {
        payload = json;
        break;
      }

      const errMsg =
        json?.error?.message ||
        `Gemini API error (${response.status}): ${response.statusText}`;
      lastError = errMsg;

      if (response.status === 429) {
        // A quota error, not an overload: try one other model (they have
        // separate free quotas), then stop instead of burning every model.
        quotaHits += 1;
        if (quotaHits >= 2) {
          throw new GeminiQuotaError(
            "The free AI quota is used up for now. Please try again later (it resets daily)."
          );
        }
        continue;
      }

      if (!isRetryableOverload(response.status, errMsg)) {
        throw new Error(errMsg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout =
        (err instanceof Error && err.name === "TimeoutError") ||
        msg.toLowerCase().includes("aborted") ||
        msg.toLowerCase().includes("timed out");
      if (isTimeout) {
        lastError = `${model} timed out under high demand`;
        continue;
      }
      throw err;
    }
  }

  if (!payload) {
    if (quotaHits > 0) {
      throw new GeminiQuotaError(
        "The free AI quota is used up for now. Please try again later (it resets daily)."
      );
    }
    throw new Error(lastError);
  }

  const text: string | undefined =
    payload?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? "")
      .join("") || undefined;

  if (!text) {
    const blockReason = payload?.promptFeedback?.blockReason;
    throw new Error(
      blockReason
        ? `Gemini blocked the response (${blockReason}).`
        : "Gemini returned an empty response. Please try again."
    );
  }

  const finishReason: string | undefined = payload?.candidates?.[0]?.finishReason;

  if (!options.jsonMode) {
    return text as unknown as T;
  }

  // Strip optional markdown code fences if present
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(
      finishReason === "MAX_TOKENS"
        ? "The AI answer was too long and got cut off. Try again, or shorten the input."
        : "Gemini returned malformed JSON. Try running the request again."
    );
  }
}
