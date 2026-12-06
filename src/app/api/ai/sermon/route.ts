import { NextResponse } from "next/server";
import { sanitizeRichNoteHtml } from "@/lib/rich-text";
import { callGemini, GeminiPart, resolveApiKey, resolveModel } from "@/lib/gemini";
import { createNote } from "@/lib/storage";
import { getSessionUser } from "@/lib/auth";
import { enforceAiQuota } from "@/lib/ai-quota";
import { buildEffectiveTheologySystemInstruction } from "@/lib/theology";
import { StudyNote } from "@/lib/types";
import {
  GeminiUploadedFile,
  deleteGeminiFile,
  uploadAudioToGeminiFiles,
  waitForGeminiFileActive,
} from "@/lib/gemini-files";

interface SermonAIOutput {
  title: string;
  speaker?: string;
  summary: string;
  tags: string[];
  keyThemes: string[];
  outline: { heading: string; points: string[] }[];
  scriptureReferences: { reference: string; context: string }[];
  actionableTakeaways: string[];
  reflectionQuestions: string[];
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in before generating sermon notes." },
        { status: 401 }
      );
    }

    const overLimit = await enforceAiQuota(request, user);
    if (overLimit) return overLimit;

    const apiKey = resolveApiKey(request);
    const model = await resolveModel(request);

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Missing Gemini API key. Open Settings and add your Google AI Studio API key.",
        },
        { status: 400 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let title = "";
    let speaker = "";
    let church = "";
    let series = "";
    let rawNotes = "";
    let rawNotesHtml = "";
    let liveTranscript = "";
    let durationSeconds: number | undefined;
    let audioPart: GeminiPart | null = null;
    let uploadedFile: GeminiUploadedFile | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      title = String(form.get("title") || "");
      speaker = String(form.get("speaker") || "");
      church = String(form.get("church") || "");
      series = String(form.get("series") || "");
      rawNotes = String(form.get("rawNotes") || "");
      rawNotesHtml = String(form.get("rawNotesHtml") || "");
      liveTranscript = String(form.get("liveTranscript") || "");
      const dur = Number(form.get("durationSeconds") || 0);
      if (dur > 0) durationSeconds = dur;

      const audioFile = form.get("audio");
      if (audioFile && audioFile instanceof File && audioFile.size > 0) {
        const bytes = await audioFile.arrayBuffer();
        const mime = (audioFile.type || "audio/webm").split(";")[0];
        // Upload directly to Gemini Files API so 45-90 min sermons work reliably!
        const uploaded = await uploadAudioToGeminiFiles(bytes, mime, apiKey);
        uploadedFile = uploaded;
        // Large files are still PROCESSING right after upload.
        try {
          await waitForGeminiFileActive(uploaded.name, apiKey);
        } catch (err) {
          await deleteGeminiFile(uploaded.name, apiKey);
          throw err;
        }
        audioPart = {
          fileData: {
            mimeType: uploaded.mimeType,
            fileUri: uploaded.uri,
          },
        };
      }
    } else {
      const body = (await request.json()) as {
        title?: string;
        speaker?: string;
        church?: string;
        series?: string;
        rawNotes?: string;
        liveTranscript?: string;
        audioBase64?: string;
        audioMimeType?: string;
        durationSeconds?: number;
      };
      title = body.title || "";
      speaker = body.speaker || "";
      church = body.church || "";
      series = body.series || "";
      rawNotes = body.rawNotes || "";
      liveTranscript = body.liveTranscript || "";
      durationSeconds = body.durationSeconds;

      if (body.audioBase64 && body.audioMimeType) {
        audioPart = {
          inlineData: {
            mimeType: body.audioMimeType.split(";")[0],
            data: body.audioBase64,
          },
        };
      }
    }

    const hasAudio = Boolean(audioPart);
    const hasNotes = rawNotes.trim().length > 0;
    const hasLiveTranscript = liveTranscript.trim().length > 0;

    if (!hasAudio && !hasNotes && !hasLiveTranscript) {
      return NextResponse.json(
        {
          error:
            "Please record/upload audio, capture live captions, or type some sermon notes first.",
        },
        { status: 400 }
      );
    }

    const parts: GeminiPart[] = [];
    if (audioPart) parts.push(audioPart);

    const promptText = `You are Lamp, a thoughtful, warm, and biblically faithful AI Bible study & sermon note assistant.
Analyze the provided sermon inputs (${[
      hasAudio && "sermon audio recording",
      hasLiveTranscript && "live speech transcript",
      hasNotes && "user's personal live notes",
    ]
      .filter(Boolean)
      .join(", ")}).

${title ? `User's tentative title: ${title}` : ""}
${speaker ? `Speaker / Pastor: ${speaker}` : ""}
${church ? `Church / Context: ${church}` : ""}
${series ? `Sermon Series: ${series}` : ""}
${hasLiveTranscript ? `\nLive Captured Transcript:\n"""\n${liveTranscript.slice(0, 50000)}\n"""` : ""}
${hasNotes ? `\nUser's Live Notes:\n"""\n${rawNotes}\n"""` : ""}

Return ONLY valid JSON matching this exact schema:
{
  "title": "A clear, compelling title for this sermon or study",
  "speaker": "Speaker name if known or mentioned, else empty string",
  "summary": "A rich 2-4 sentence executive summary capturing the core biblical message",
  "tags": ["3 to 5 concise topic or Bible book tags"],
  "keyThemes": ["3 to 5 overarching theological or spiritual themes"],
  "outline": [
    {
      "heading": "Main section heading (include verse range if applicable)",
      "points": ["Clear, memorable bullet points from the teaching"]
    }
  ],
  "scriptureReferences": [
    {
      "reference": "Standard Bible reference e.g. Romans 8:28 or John 15:1-5",
      "context": "Brief note on how the speaker used this passage"
    }
  ],
  "actionableTakeaways": ["3 to 5 concrete, practical life applications for the week ahead"],
  "reflectionQuestions": ["2 to 4 thoughtful journaling or small-group reflection questions"]
}
Do NOT include a transcript: it is produced separately.`;

    parts.push({ text: promptText });

    let aiData: SermonAIOutput;
    try {
      aiData = await callGemini<SermonAIOutput>({
        apiKey,
        model,
        systemInstruction: await buildEffectiveTheologySystemInstruction("sermon"),
        parts,
        jsonMode: true,
        temperature: 0.35,
        // Notes only (a small JSON object): no 12,000-token transcript in this call.
        maxOutputTokens: 8192,
        timeoutMs: 90000,
        maxAttempts: 2,
      });
    } catch (err) {
      if (uploadedFile) await deleteGeminiFile(uploadedFile.name, apiKey);
      throw err;
    }

    const now = new Date().toISOString();
    const note: StudyNote = {
      id: crypto.randomUUID(),
      title: title.trim() || aiData.title || "Sermon Study Note",
      sourceType: "sermon",
      series: series.trim() || undefined,
      speaker: speaker.trim() || aiData.speaker || undefined,
      churchOrChannel: church.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      tags: Array.isArray(aiData.tags) ? aiData.tags.slice(0, 6) : [],
      summary: aiData.summary || "",
      keyThemes: Array.isArray(aiData.keyThemes) ? aiData.keyThemes : [],
      outline: Array.isArray(aiData.outline) ? aiData.outline : [],
      scriptureReferences: Array.isArray(aiData.scriptureReferences)
        ? aiData.scriptureReferences
        : [],
      actionableTakeaways: (aiData.actionableTakeaways || []).map((text, i) => ({
        id: `takeaway-${Date.now()}-${i}`,
        text,
        completed: false,
      })),
      reflectionQuestions: Array.isArray(aiData.reflectionQuestions)
        ? aiData.reflectionQuestions
        : [],
      personalNotes: rawNotes.trim() || "",
      // Formatting typed while recording (bold, highlights, lists), made safe.
      personalNotesHtml:
        (rawNotes.trim() && sanitizeRichNoteHtml(rawNotesHtml, 50000)) || undefined,
      // The full audio transcript is written by /api/ai/sermon/transcript afterwards.
      transcript: liveTranscript.trim() || undefined,
      durationSeconds,
    };

    const saved = await createNote(note, user.id);
    return NextResponse.json(
      {
        note: saved,
        ...(uploadedFile
          ? {
              transcriptJob: {
                fileName: uploadedFile.name,
                fileUri: uploadedFile.uri,
                mimeType: uploadedFile.mimeType,
              },
            }
          : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process sermon notes";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
