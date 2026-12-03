import { NextResponse } from "next/server";
import { DEFAULT_GEMINI_MODEL, resolveApiKey, serverDefaultModel } from "@/lib/gemini";
import { getSessionUser } from "@/lib/auth";
import { getAppAiModel, isValidGeminiModelId, setAppAiModel } from "@/lib/app-settings";

interface RawGeminiModel {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const res = await listModels(request);
  if (user.role !== "admin") return res;
  // The Owner also sees which model everyone is on, for the Settings picker.
  const body = (await res.json()) as Record<string, unknown>;
  return NextResponse.json({
    ...body,
    appModel: await getAppAiModel(),
    serverDefault: serverDefaultModel(),
  });
}

/**
 * Owner only: set the AI model for everyone. Body: { model: "" } goes back to
 * the server default (GEMINI_MODEL). The model is checked against Google's
 * model list first, which spends no AI quota.
 */
export async function PUT(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Owner permission required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { model?: unknown };
  const model = typeof body.model === "string" ? body.model.trim() : "";
  if (model && !isValidGeminiModelId(model)) {
    return NextResponse.json(
      { error: "That doesn't look like a Gemini model name." },
      { status: 400 }
    );
  }

  if (model) {
    const apiKey = resolveApiKey(request);
    if (apiKey) {
      const check = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`,
        { headers: { "x-goog-api-key": apiKey } }
      ).catch(() => null);
      if (check && (check.status === 404 || check.status === 400)) {
        return NextResponse.json(
          { error: `Google doesn't offer a model called ${model} on this key.` },
          { status: 400 }
        );
      }
    }
  }

  try {
    const saved = await setAppAiModel(model);
    return NextResponse.json({
      appModel: saved,
      serverDefault: serverDefaultModel(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save the model.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function listModels(request: Request) {
  try {

    const apiKey = resolveApiKey(request);
    if (!apiKey) {
      return NextResponse.json({
        models: [
          {
            id: DEFAULT_GEMINI_MODEL,
            label: "Gemini Flash-Lite, latest (Recommended)",
          },
        ],
      });
    }

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",
      { headers: { "x-goog-api-key": apiKey } }
    );

    if (!res.ok) {
      return NextResponse.json({
        models: [
          {
            id: DEFAULT_GEMINI_MODEL,
            label: "Gemini Flash-Lite, latest (Recommended)",
          },
        ],
      });
    }

    const data = (await res.json()) as { models?: RawGeminiModel[] };
    const filtered = (data.models || [])
      .filter((m) => {
        const id = (m.name || "").replace(/^models\//, "");
        const methods = m.supportedGenerationMethods || [];
        return (
          id.startsWith("gemini-") &&
          !id.includes("embedding") &&
          !id.includes("tts") &&
          !id.includes("imagen") &&
          !id.includes("image") &&
          !id.includes("banana") &&
          !id.includes("robotics") &&
          !id.includes("computer-use") &&
          !id.includes("transcribe") &&
          !id.includes("veo") &&
          methods.includes("generateContent")
        );
      })
      .map((m) => {
        const id = (m.name || "").replace(/^models\//, "");
        const display = m.displayName || id;
        return {
          id,
          label:
            id === DEFAULT_GEMINI_MODEL
              ? `${display} (${id}) — Recommended`
              : `${display} (${id})`,
        };
      });

    // Put default model at the top if present
    filtered.sort((a, b) => {
      if (a.id === DEFAULT_GEMINI_MODEL) return -1;
      if (b.id === DEFAULT_GEMINI_MODEL) return 1;
      return b.id.localeCompare(a.id);
    });

    if (filtered.length === 0) {
      filtered.push({
        id: DEFAULT_GEMINI_MODEL,
        label: "Gemini Flash-Lite, latest (Recommended)",
      });
    }

    return NextResponse.json({ models: filtered });
  } catch {
    return NextResponse.json({
      models: [
        {
          id: DEFAULT_GEMINI_MODEL,
          label: "Gemini Flash-Lite, latest (Recommended)",
        },
      ],
    });
  }
}
