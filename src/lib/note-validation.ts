import {
  ActionTakeaway,
  NoteSourceType,
  OutlineSection,
  ScriptureRef,
  StudyNote,
} from "./types";
import { richHtmlToPlainText, sanitizeRichNoteHtml } from "./rich-text";

const SOURCE_TYPES: NoteSourceType[] = ["sermon", "youtube", "scan", "verse", "manual"];

function str(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  return v.slice(0, max);
}

function strList(v: unknown, maxItems: number, maxLen: number): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v
    .filter((x): x is string => typeof x === "string")
    .slice(0, maxItems)
    .map((x) => x.slice(0, maxLen));
}

/** Only https: links (and empty) are kept for source and thumbnail URLs. */
export function safeHttpsUrl(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  if (!trimmed || trimmed.length > 2000) return undefined;
  try {
    const u = new URL(trimmed);
    return u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function outline(v: unknown): OutlineSection[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 60).flatMap((s) => {
    if (!s || typeof s !== "object") return [];
    const o = s as Record<string, unknown>;
    return [
      {
        heading: str(o.heading, 300) ?? "",
        points: strList(o.points, 50, 2000) ?? [],
      },
    ];
  });
}

function scriptureRefs(v: unknown): ScriptureRef[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 200).flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    const reference = str(o.reference, 120);
    if (!reference) return [];
    const context = str(o.context, 2000);
    return [{ reference, ...(context ? { context } : {}) }];
  });
}

function takeaways(v: unknown): ActionTakeaway[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 100).flatMap((t) => {
    if (!t || typeof t !== "object") return [];
    const o = t as Record<string, unknown>;
    const text = str(o.text, 2000);
    if (!text) return [];
    return [
      {
        id: str(o.id, 100) || crypto.randomUUID(),
        text,
        completed: Boolean(o.completed),
      },
    ];
  });
}

/**
 * Copies only known StudyNote fields from a request body, with length caps and
 * https-only URLs. Fields not present in the body are left out (for PATCH).
 */
export function cleanNoteFields(raw: unknown): Partial<StudyNote> {
  if (!raw || typeof raw !== "object") return {};
  const b = raw as Record<string, unknown>;
  const out: Partial<StudyNote> = {};

  if ("title" in b) out.title = str(b.title, 300)?.trim() || "Untitled Study Note";
  if ("sourceType" in b && SOURCE_TYPES.includes(b.sourceType as NoteSourceType)) {
    out.sourceType = b.sourceType as NoteSourceType;
  }
  if ("series" in b) out.series = str(b.series, 200)?.trim() || undefined;
  if ("speaker" in b) out.speaker = str(b.speaker, 200)?.trim() || undefined;
  if ("churchOrChannel" in b) out.churchOrChannel = str(b.churchOrChannel, 200)?.trim() || undefined;
  if ("sourceUrl" in b) out.sourceUrl = safeHttpsUrl(b.sourceUrl);
  if ("thumbnailUrl" in b) out.thumbnailUrl = safeHttpsUrl(b.thumbnailUrl);
  if ("pinned" in b) out.pinned = Boolean(b.pinned);
  if ("tags" in b) out.tags = strList(b.tags, 50, 80) ?? [];
  if ("summary" in b) out.summary = str(b.summary, 20000) ?? "";
  if ("keyThemes" in b) out.keyThemes = strList(b.keyThemes, 50, 500) ?? [];
  if ("outline" in b) out.outline = outline(b.outline) ?? [];
  if ("scriptureReferences" in b) out.scriptureReferences = scriptureRefs(b.scriptureReferences) ?? [];
  if ("actionableTakeaways" in b) out.actionableTakeaways = takeaways(b.actionableTakeaways) ?? [];
  if ("reflectionQuestions" in b) out.reflectionQuestions = strList(b.reflectionQuestions, 50, 1000) ?? [];
  if ("transcript" in b) out.transcript = str(b.transcript, 300000) || undefined;
  if ("durationSeconds" in b) {
    const d = Number(b.durationSeconds);
    out.durationSeconds = Number.isFinite(d) && d >= 0 && d <= 86400 ? d : undefined;
  }
  if ("personalNotes" in b) out.personalNotes = str(b.personalNotes, 50000) ?? "";
  if ("personalNotesHtml" in b) {
    const html = typeof b.personalNotesHtml === "string" ? sanitizeRichNoteHtml(b.personalNotesHtml, 50000) : "";
    out.personalNotesHtml = html || undefined;
    if (!("personalNotes" in b)) out.personalNotes = html ? richHtmlToPlainText(html) : "";
  }
  return out;
}

export function safeNoteId(v: unknown): string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(v) ? v : crypto.randomUUID();
}

export function safeIsoDate(v: unknown, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : fallback;
}
