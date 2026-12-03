import { NextResponse } from "next/server";
import { callGemini, GeminiPart, resolveApiKey, resolveModel } from "@/lib/gemini";
import { createNote } from "@/lib/storage";
import { getSessionUser } from "@/lib/auth";
import { enforceAiQuota } from "@/lib/ai-quota";
import { buildEffectiveTheologySystemInstruction } from "@/lib/theology";
import { StudyNote } from "@/lib/types";

const CHUNK_CHAR_LIMIT = 45000;

interface YouTubeChapter {
  title: string;
  startSeconds: number;
}

interface YouTubeMeta {
  videoId: string;
  canonicalUrl: string;
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  hasCaptions?: boolean;
  isRecentLivestream?: boolean;
  urlStartSeconds?: number;
  chapters?: YouTubeChapter[];
}

interface CaptionSegment {
  startSec: number;
  text: string;
}

interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  kind?: string;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);

/** Only real YouTube links with a well-formed 11-character id get through. */
function extractVideoId(input: string): string | null {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;
    let id: string | null = null;
    if (host === "youtu.be") {
      id = url.pathname.replace(/^\//, "").split("/")[0] || null;
    } else if (url.searchParams.has("v")) {
      id = url.searchParams.get("v");
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      const idx = parts.findIndex((p) => p === "embed" || p === "live" || p === "shorts");
      if (idx !== -1 && parts[idx + 1]) id = parts[idx + 1];
    }
    return id && VIDEO_ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

function parseTimestampToSeconds(input?: string | number | null): number | undefined {
  if (typeof input === "number") {
    return Number.isFinite(input) && input >= 0 ? Math.floor(input) : undefined;
  }
  if (!input || typeof input !== "string") return undefined;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return undefined;

  // Plain seconds e.g. "1920" or "1920s"
  const plainSec = trimmed.match(/^(\d+)s?$/);
  if (plainSec) {
    return parseInt(plainSec[1], 10);
  }

  // H:MM:SS or MM:SS
  const colonParts = trimmed.split(":").map((p) => p.trim());
  if (
    (colonParts.length === 2 || colonParts.length === 3) &&
    colonParts.every((p) => /^\d{1,3}$/.test(p))
  ) {
    const nums = colonParts.map((p) => parseInt(p, 10));
    if (nums.length === 2) {
      const [m, s] = nums;
      return m * 60 + s;
    }
    const [h, m, s] = nums;
    return h * 3600 + m * 60 + s;
  }

  // YouTube duration shorthand e.g. "1h12m30s" or "32m"
  const hmsMatch = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
    const h = parseInt(hmsMatch[1] || "0", 10);
    const m = parseInt(hmsMatch[2] || "0", 10);
    const s = parseInt(hmsMatch[3] || "0", 10);
    return h * 3600 + m * 60 + s;
  }

  return undefined;
}

function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function extractUrlStartSeconds(input: string): number | undefined {
  try {
    const url = new URL(input.trim());
    const t = url.searchParams.get("t") || url.searchParams.get("start");
    return parseTimestampToSeconds(t);
  } catch {
    return undefined;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(parseInt(code, 10)));
}

function parseChaptersFromDescription(desc: string): YouTubeChapter[] {
  if (!desc) return [];
  const chapters: YouTubeChapter[] = [];
  const seen = new Set<number>();
  for (const line of desc.split(/\r?\n/)) {
    const m = line
      .trim()
      .match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—|]?\s*(.+)$/);
    if (!m) continue;
    const secs = parseTimestampToSeconds(m[1]);
    const label = m[2].trim().slice(0, 60);
    if (secs !== undefined && label && !seen.has(secs)) {
      seen.add(secs);
      chapters.push({ title: label, startSeconds: secs });
    }
  }
  return chapters.length >= 2 ? chapters.slice(0, 12) : [];
}

interface WatchInspection {
  durationSeconds?: number;
  isLiveContent?: boolean;
  publishDate?: string;
  innertubeApiKey?: string;
  watchCaptionTracks: CaptionTrack[];
  chapters: YouTubeChapter[];
}

async function inspectYouTubeWatchPage(videoId: string): Promise<WatchInspection> {
  const empty: WatchInspection = { watchCaptionTracks: [], chapters: [] };
  try {
    const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!watchRes.ok) return empty;
    const html = await watchRes.text();

    const durMatch = html.match(/"lengthSeconds":"(\d+)"/);
    const durationSeconds = durMatch ? parseInt(durMatch[1], 10) : undefined;
    const isLiveContent = /"isLiveContent":true/.test(html);
    const pubMatch = html.match(/"publishDate":"([^"]+)"/);
    const apiKeyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);

    let watchCaptionTracks: CaptionTrack[] = [];
    const captionMatch = html.match(/"captionTracks":(\[.*?\])/);
    if (captionMatch) {
      try {
        watchCaptionTracks = JSON.parse(captionMatch[1]) as CaptionTrack[];
      } catch {
        // ignore malformed JSON
      }
    }

    let chapters: YouTubeChapter[] = [];
    const descMatch = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
    if (descMatch) {
      try {
        const desc = JSON.parse(`"${descMatch[1]}"`) as string;
        chapters = parseChaptersFromDescription(desc);
      } catch {
        // ignore
      }
    }

    return {
      durationSeconds,
      isLiveContent,
      publishDate: pubMatch?.[1],
      innertubeApiKey: apiKeyMatch?.[1],
      watchCaptionTracks,
      chapters,
    };
  } catch {
    return empty;
  }
}

async function fetchInnertubeCaptionTracks(
  videoId: string,
  innertubeApiKey?: string
): Promise<CaptionTrack[]> {
  if (!innertubeApiKey) return [];
  try {
    const res = await fetch(
      `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(
        innertubeApiKey
      )}&prettyPrint=false`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
        },
        body: JSON.stringify({
          videoId,
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "20.10.38",
              androidSdkVersion: 34,
              hl: "en",
              gl: "US",
            },
          },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json().catch(() => null)) as {
      captions?: {
        playerCaptionsTracklistRenderer?: {
          captionTracks?: CaptionTrack[];
        };
      };
    } | null;
    return json?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  } catch {
    return [];
  }
}

function selectPreferredTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  if (!tracks.length) return null;
  // Prefer human English captions, then auto-generated English, then first available
  return (
    tracks.find(
      (t) => t.languageCode?.startsWith("en") && t.kind !== "asr" && t.baseUrl
    ) ||
    tracks.find((t) => t.languageCode?.startsWith("en") && t.baseUrl) ||
    tracks.find((t) => Boolean(t.baseUrl)) ||
    null
  );
}

function parseCaptionXmlSegments(xml: string): CaptionSegment[] {
  const segments: CaptionSegment[] = [];

  // Format 1: YouTube timedtext format="3" (<p t="ms" d="ms"><s>...</s></p>)
  for (const m of xml.matchAll(/<p\b[^>]*\bt="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)) {
    const startSec = parseInt(m[1], 10) / 1000;
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ""))
      .replace(/>>\s*/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (text && !/^\[(?:music|applause|laughter)\]$/i.test(text)) {
      segments.push({ startSec, text });
    }
  }

  if (segments.length > 0) return segments;

  // Format 2: Legacy timedtext XML (<text start="sec" dur="sec">...</text>)
  for (const m of xml.matchAll(
    /<text\b[^>]*\bstart="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g
  )) {
    const startSec = parseFloat(m[1]);
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    if (text && !/^\[(?:music|applause|laughter)\]$/i.test(text)) {
      segments.push({ startSec: Number.isFinite(startSec) ? startSec : 0, text });
    }
  }

  return segments;
}

async function fetchTimestampedTranscript(
  videoId: string,
  inspection: WatchInspection
): Promise<CaptionSegment[] | null> {
  // Innertube ANDROID provides reliable signed srv3 caption URLs; fall back to watch HTML tracks
  const androidTracks = await fetchInnertubeCaptionTracks(
    videoId,
    inspection.innertubeApiKey
  );
  const candidateTrackLists = [androidTracks, inspection.watchCaptionTracks];

  for (const list of candidateTrackLists) {
    const preferred = selectPreferredTrack(list);
    if (!preferred?.baseUrl) continue;
    try {
      const capRes = await fetch(preferred.baseUrl, {
        signal: AbortSignal.timeout(10000),
      });
      if (!capRes.ok) continue;
      const xml = await capRes.text();
      if (!xml || xml.length < 40) continue;
      const segments = parseCaptionXmlSegments(xml);
      if (segments.length > 5) {
        return segments;
      }
    } catch {
      // try next track list
    }
  }

  return null;
}

async function fetchYouTubeMeta(
  videoId: string,
  rawUrl: string,
  inspection?: WatchInspection
): Promise<YouTubeMeta> {
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const meta: YouTubeMeta = {
    videoId,
    canonicalUrl,
    thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    urlStartSeconds: extractUrlStartSeconds(rawUrl),
  };

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (oembedRes.ok) {
      const oembed = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      meta.title = oembed.title;
      meta.author = oembed.author_name;
      if (oembed.thumbnail_url) meta.thumbnailUrl = oembed.thumbnail_url;
    }
  } catch {
    // Non-fatal
  }

  if (inspection) {
    meta.durationSeconds = inspection.durationSeconds;
    meta.hasCaptions = inspection.watchCaptionTracks.length > 0;
    meta.chapters = inspection.chapters;
    if (inspection.isLiveContent && !meta.hasCaptions) {
      meta.isRecentLivestream = true;
    }
  }

  return meta;
}

function splitTranscriptIntoChunks(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + maxChars);
    if (end < text.length) {
      const sentenceBreak = text.lastIndexOf(". ", end);
      const spaceBreak = text.lastIndexOf(" ", end);
      if (sentenceBreak > cursor + maxChars * 0.65) {
        end = sentenceBreak + 1;
      } else if (spaceBreak > cursor + maxChars * 0.65) {
        end = spaceBreak;
      }
    }
    const slice = text.slice(cursor, end).trim();
    if (slice) chunks.push(slice);
    cursor = end;
  }
  return chunks;
}

interface YouTubeAIOutput {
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
        { error: "Please sign in before summarizing YouTube sermons." },
        { status: 401 }
      );
    }

    const overLimit = await enforceAiQuota(request, user);
    if (overLimit) return overLimit;

    const apiKey = resolveApiKey(request);
    const model = await resolveModel(request);

    const body = (await request.json()) as {
      url?: string;
      series?: string;
      manualTranscript?: string;
      focusPrompt?: string;
      startTime?: string | number;
      endTime?: string | number;
      previewOnly?: boolean;
    };

    if (!body.url?.trim()) {
      return NextResponse.json(
        { error: "Please paste a valid YouTube sermon URL." },
        { status: 400 }
      );
    }

    const videoId = extractVideoId(body.url);
    if (!videoId) {
      return NextResponse.json(
        {
          error:
            "That doesn't look like a valid YouTube link. Try a youtube.com/watch?v=... or youtu.be/... URL.",
        },
        { status: 400 }
      );
    }

    const inspection = await inspectYouTubeWatchPage(videoId);
    const meta = await fetchYouTubeMeta(videoId, body.url, inspection);

    if (body.previewOnly) {
      return NextResponse.json({ meta });
    }

    // Resolve optional Sermon Time Frame (Start / End)
    const startSeconds = parseTimestampToSeconds(body.startTime);
    const endSeconds = parseTimestampToSeconds(body.endTime);

    if (
      startSeconds !== undefined &&
      endSeconds !== undefined &&
      endSeconds <= startSeconds
    ) {
      return NextResponse.json(
        {
          error: "End time must be later than Start time (e.g. Start 32:00, End 1:15:00).",
        },
        { status: 400 }
      );
    }

    if (
      startSeconds !== undefined &&
      meta.durationSeconds &&
      startSeconds >= meta.durationSeconds
    ) {
      return NextResponse.json(
        {
          error: `Start time (${formatClock(startSeconds)}) is past the end of this video (${formatClock(meta.durationSeconds)}).`,
        },
        { status: 400 }
      );
    }

    const clampedEndSeconds =
      endSeconds !== undefined && meta.durationSeconds
        ? Math.min(endSeconds, meta.durationSeconds)
        : endSeconds;

    const timeFrameLabel =
      startSeconds !== undefined || clampedEndSeconds !== undefined
        ? `${formatClock(startSeconds ?? 0)} – ${
            clampedEndSeconds !== undefined
              ? formatClock(clampedEndSeconds)
              : meta.durationSeconds
              ? formatClock(meta.durationSeconds)
              : "end"
          }`
        : undefined;

    let transcript: string | null = body.manualTranscript?.trim() || null;

    if (!transcript) {
      const segments = await fetchTimestampedTranscript(videoId, inspection);
      if (segments && segments.length > 0) {
        const filtered = segments.filter((s) => {
          if (startSeconds !== undefined && s.startSec < startSeconds) return false;
          if (clampedEndSeconds !== undefined && s.startSec > clampedEndSeconds)
            return false;
          return true;
        });

        const joined = filtered
          .map((s) => s.text)
          .join(" ")
          .replace(/\[music\]/gi, "")
          .replace(/\s+/g, " ")
          .trim();

        if (joined.length > 80) {
          transcript = joined;
        } else if (timeFrameLabel) {
          const firstSpoken = segments[0]?.startSec;
          const lastSpoken = segments[segments.length - 1]?.startSec;
          return NextResponse.json(
            {
              error: `Almost no spoken words were found between ${timeFrameLabel} (that window may be mostly worship music or silence). Try adjusting the time frame${
                firstSpoken !== undefined && lastSpoken !== undefined
                  ? ` — spoken captions span roughly ${formatClock(firstSpoken)} to ${formatClock(lastSpoken)}`
                  : ""
              }.`,
            },
            { status: 400 }
          );
        }
      }
    }

    const promptSchema = `Return ONLY valid JSON matching this exact schema:
{
  "title": "A clear, compelling sermon study title",
  "speaker": "Speaker or pastor name if identifiable, else empty string",
  "summary": "A rich 3-4 sentence overview of the sermon's central message and biblical arc",
  "tags": ["3 to 5 concise topic or Bible book tags"],
  "keyThemes": ["3 to 5 core biblical themes from the sermon"],
  "outline": [
    {
      "heading": "Major point or movement of the sermon",
      "points": ["Detailed sub-points, illustrations, and biblical insights"]
    }
  ],
  "scriptureReferences": [
    {
      "reference": "Standard Bible reference e.g. Ephesians 2:8-9",
      "context": "How this verse was explained or applied in the sermon"
    }
  ],
  "actionableTakeaways": ["3 to 5 practical, personalized life-application steps"],
  "reflectionQuestions": ["2 to 4 deep reflection or discussion questions"]
}`;

    const baseInstruction = `You are Lamp, a thoughtful Bible study assistant creating structured sermon study notes from a YouTube sermon.
Video Title: ${meta.title || "Unknown"}
Channel: ${meta.author || "Unknown"}
${timeFrameLabel ? `Selected Sermon Time Frame: ${timeFrameLabel}` : ""}
${body.focusPrompt ? `User's specific focus request: ${body.focusPrompt}` : ""}
Focus strictly on the biblical sermon and teaching message (skip any countdowns, worship song lyrics, announcements, or offering segments).
${promptSchema}`;

    let aiData: YouTubeAIOutput;

    if (transcript) {
      const chunks = splitTranscriptIntoChunks(transcript, CHUNK_CHAR_LIMIT);

      if (chunks.length === 1) {
        const parts: GeminiPart[] = [
          {
            text: `${baseInstruction}\n\nSermon Transcript:\n"""\n${chunks[0]}\n"""`,
          },
        ];
        aiData = await callGemini<YouTubeAIOutput>({
          apiKey: apiKey || undefined,
          model,
          systemInstruction: await buildEffectiveTheologySystemInstruction("youtube"),
          parts,
          jsonMode: true,
          temperature: 0.35,
          timeoutMs: 40000,
        });
      } else {
        // Multi-section digestion so long 60-120+ min sermons keep their entire conclusion intact
        const sectionNotes: string[] = [];
        for (let i = 0; i < chunks.length; i++) {
          const digest = await callGemini<string>({
            apiKey: apiKey || undefined,
            model,
            systemInstruction: await buildEffectiveTheologySystemInstruction("youtube"),
            parts: [
              {
                text: `You are Lamp, summarizing Part ${i + 1} of ${chunks.length} of a YouTube church service / sermon ("${meta.title || "Sermon"}").
Skip any countdowns, worship lyrics, or announcements. Extract all major teaching points, illustrations, speaker clues, conclusions/calls to action, and every Scripture reference mentioned in this section. Be thorough and concise.

Section ${i + 1} Transcript:
"""
${chunks[i]}
"""`,
              },
            ],
            temperature: 0.3,
            timeoutMs: 35000,
          });
          sectionNotes.push(`=== Part ${i + 1} of ${chunks.length} ===\n${digest.trim()}`);
        }

        aiData = await callGemini<YouTubeAIOutput>({
          apiKey: apiKey || undefined,
          model,
          systemInstruction: await buildEffectiveTheologySystemInstruction("youtube"),
          parts: [
            {
              text: `${baseInstruction}\n\nComplete Section-by-Section Sermon Digest (covering all ${chunks.length} parts from beginning to conclusion):\n"""\n${sectionNotes.join("\n\n")}\n"""`,
            },
          ],
          jsonMode: true,
          temperature: 0.35,
          timeoutMs: 40000,
        });
      }
    } else {
      // Native Gemini multimodal YouTube URL path with optional videoMetadata start/end trimming!
      const videoPart: GeminiPart = {
        fileData: {
          fileUri: meta.canonicalUrl,
        },
        ...(startSeconds !== undefined || clampedEndSeconds !== undefined
          ? {
              videoMetadata: {
                ...(startSeconds !== undefined
                  ? { startOffset: `${startSeconds}s` }
                  : {}),
                ...(clampedEndSeconds !== undefined
                  ? { endOffset: `${clampedEndSeconds}s` }
                  : {}),
              },
            }
          : {}),
      };

      try {
        aiData = await callGemini<YouTubeAIOutput>({
          apiKey: apiKey || undefined,
          model,
          systemInstruction: await buildEffectiveTheologySystemInstruction("youtube"),
          parts: [videoPart, { text: baseInstruction }],
          jsonMode: true,
          temperature: 0.35,
          timeoutMs: 60000,
        });
      } catch (geminiErr) {
        const msg = geminiErr instanceof Error ? geminiErr.message : "";
        if (
          msg.toLowerCase().includes("permission") ||
          msg.includes("403") ||
          msg.toLowerCase().includes("not found")
        ) {
          return NextResponse.json(
            {
              error: meta.isRecentLivestream
                ? "YouTube is still processing captions and AI video access for this recent livestream (that usually takes a few hours after a live service ends). Try again once YouTube finishes processing, pick an earlier service, or paste the transcript below."
                : "YouTube doesn't have public captions or external AI access enabled for this video (it may be unlisted, age/copyright restricted, or still processing). You can still summarize it right away by pasting the transcript below.",
              needsTranscript: true,
            },
            { status: 422 }
          );
        }
        throw geminiErr;
      }
    }

    const effectiveDuration =
      startSeconds !== undefined || clampedEndSeconds !== undefined
        ? Math.max(
            0,
            (clampedEndSeconds ?? meta.durationSeconds ?? 0) - (startSeconds ?? 0)
          ) || undefined
        : meta.durationSeconds;

    const sourceUrlWithStart =
      startSeconds && startSeconds > 0
        ? `${meta.canonicalUrl}&t=${startSeconds}s`
        : meta.canonicalUrl;

    const now = new Date().toISOString();
    const note: StudyNote = {
      id: crypto.randomUUID(),
      title: aiData.title || meta.title || "YouTube Sermon Notes",
      sourceType: "youtube",
      series: body.series?.trim() || undefined,
      speaker: aiData.speaker || meta.author || undefined,
      churchOrChannel: meta.author || undefined,
      sourceUrl: sourceUrlWithStart,
      thumbnailUrl: meta.thumbnailUrl,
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
        id: `yt-takeaway-${Date.now()}-${i}`,
        text,
        completed: false,
      })),
      reflectionQuestions: Array.isArray(aiData.reflectionQuestions)
        ? aiData.reflectionQuestions
        : [],
      personalNotes: timeFrameLabel
        ? `Summarized segment: ${timeFrameLabel}`
        : "",
      transcript: transcript || undefined,
      durationSeconds: effectiveDuration,
    };

    const saved = await createNote(note, user.id);
    return NextResponse.json({ note: saved }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to summarize YouTube sermon";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
