import { NextResponse } from "next/server";
import { callGemini, resolveApiKey, resolveModel } from "@/lib/gemini";
import { getSessionUser } from "@/lib/auth";
import { getNoteById, updateNote } from "@/lib/storage";
import { buildEffectiveTheologySystemInstruction } from "@/lib/theology";
import {
  deleteGeminiFile,
  isGeminiFileName,
  isGeminiFileUri,
} from "@/lib/gemini-files";

/**
 * Second step of sermon processing: a plain-text transcript of the uploaded
 * audio, written into the note the first step created. Kept separate so the
 * structured notes never wait on (or get cut off by) a 12,000-token transcript.
 * Not counted against the daily AI limit: it belongs to the same sermon.
 */
export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  const apiKey = resolveApiKey(request);
  if (!apiKey) {
    return NextResponse.json({ error: "Missing Gemini API key." }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as {
    noteId?: unknown;
    fileName?: unknown;
    fileUri?: unknown;
    mimeType?: unknown;
  } | null;
  if (
    !body ||
    typeof body.noteId !== "string" ||
    !isGeminiFileName(body.fileName) ||
    !isGeminiFileUri(body.fileUri)
  ) {
    return NextResponse.json({ error: "Invalid transcript request." }, { status: 400 });
  }
  const fileName = body.fileName;
  const mimeType =
    typeof body.mimeType === "string" && /^audio\/[a-z0-9.+-]+$/i.test(body.mimeType)
      ? body.mimeType
      : "audio/webm";

  try {
    const note = await getNoteById(body.noteId, user.id);
    if (!note) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    const transcript = await callGemini<string>({
      apiKey,
      model: await resolveModel(request),
      // Required on every AI route (AGENTS.md); the prompt below keeps the
      // transcript faithful to the speaker rather than corrected toward it.
      systemInstruction: await buildEffectiveTheologySystemInstruction("sermon"),
      parts: [
        { fileData: { mimeType, fileUri: body.fileUri } },
        {
          text: "Transcribe this sermon recording into clean, readable English paragraphs. Keep the speaker's words exactly as preached, even where they differ from your guidance; fix only obvious filler and false starts. Do not add, correct or comment on anything. Return plain text only, with no headings, commentary or markdown.",
        },
      ],
      temperature: 0.1,
      maxOutputTokens: 32768,
      timeoutMs: 240000,
      maxAttempts: 2,
    });

    const cleaned = transcript.trim();
    const updated = cleaned
      ? await updateNote(note.id, { transcript: cleaned.slice(0, 300000) }, user.id)
      : note;
    return NextResponse.json({ note: updated || note });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Transcript failed";
    return NextResponse.json({ error: message }, { status: 502 });
  } finally {
    await deleteGeminiFile(fileName, apiKey);
  }
}
