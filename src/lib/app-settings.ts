import { env } from "cloudflare:workers";

/**
 * App-wide settings the Owner changes from inside the app (stored in KV, so
 * no redeploy is needed). Today this holds only the AI model everyone uses.
 */

interface SettingsKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete?(key: string): Promise<void>;
}

const APP_AI_MODEL_KV_KEY = "lamp_app_ai_model_v1";
let memoryAiModel = "";

function getKv(): SettingsKV | null {
  const cfEnv = env as unknown as { VESSEL_NOTES?: SettingsKV };
  return cfEnv?.VESSEL_NOTES ?? null;
}

/** Gemini model ids look like "gemini-3.5-flash" or "gemini-flash-lite-latest". */
export function isValidGeminiModelId(model: string): boolean {
  return /^gemini-[a-z0-9][a-z0-9.-]{0,79}$/.test(model);
}

/** The model the Owner picked for everyone, or "" to use the server default. */
export async function getAppAiModel(): Promise<string> {
  const kv = getKv();
  try {
    const raw = kv ? await kv.get(APP_AI_MODEL_KV_KEY) : memoryAiModel;
    const model = (raw || "").trim();
    return isValidGeminiModelId(model) ? model : "";
  } catch {
    // A KV hiccup must never take AI down: fall back to the server default.
    return "";
  }
}

/** Saves the app-wide model. Pass "" to go back to the server default. */
export async function setAppAiModel(model: string): Promise<string> {
  const cleaned = model.trim();
  if (cleaned && !isValidGeminiModelId(cleaned)) {
    throw new Error("That doesn't look like a Gemini model name.");
  }
  const kv = getKv();
  if (kv) {
    if (!cleaned && kv.delete) await kv.delete(APP_AI_MODEL_KV_KEY);
    else await kv.put(APP_AI_MODEL_KV_KEY, cleaned);
  } else {
    memoryAiModel = cleaned;
  }
  return cleaned;
}
