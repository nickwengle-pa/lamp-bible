import { StudyNote } from "./types";

const clip = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

/**
 * The transcription prompt, with everything already known about this sermon
 * as a spelling guide. A transcriber that knows the speaker's name, the
 * passages preached and the words the listener typed gets names, Bible books
 * and theological terms right far more often than one working from sound alone.
 * The guide is for spelling only: it must never add words that were not said.
 */
export function buildTranscriptPrompt(
  note: Pick<
    StudyNote,
    | "title"
    | "speaker"
    | "churchOrChannel"
    | "series"
    | "scriptureReferences"
    | "keyThemes"
    | "personalNotes"
  >
): string {
  const facts: string[] = [];
  if (note.speaker) facts.push(`Speaker: ${clip(note.speaker, 120)}`);
  if (note.churchOrChannel) facts.push(`Church: ${clip(note.churchOrChannel, 120)}`);
  if (note.title) facts.push(`Sermon title: ${clip(note.title, 200)}`);
  if (note.series) facts.push(`Series: ${clip(note.series, 120)}`);
  const refs = (note.scriptureReferences || [])
    .map((r) => clip(r.reference || "", 60))
    .filter(Boolean)
    .slice(0, 40);
  if (refs.length) facts.push(`Passages preached: ${refs.join("; ")}`);
  const themes = (note.keyThemes || []).map((t) => clip(t, 80)).filter(Boolean).slice(0, 8);
  if (themes.length) facts.push(`Themes: ${themes.join("; ")}`);
  if (note.personalNotes?.trim()) {
    facts.push(`Notes the listener typed during the sermon:\n"""\n${note.personalNotes.trim().slice(0, 4000)}\n"""`);
  }

  const guide = facts.length
    ? `\n\nSPELLING GUIDE (context about this recording, not part of it):\n${facts.join("\n")}\n\nUse the guide only to spell names, places, Bible books, verse references and theological or Greek and Hebrew terms correctly when you hear them. Never add anything from the guide that is not spoken in the audio.`
    : "";

  return `Transcribe this sermon recording into clean, readable English paragraphs.

This is a live church recording made on a phone from the congregation, so expect room echo, a PA system, music, and people nearby. Transcribe the preacher. Leave out congregation chatter, and note songs or long non-speech stretches in one short bracketed line such as [music].

Keep the speaker's words exactly as preached, even where they differ from your guidance; fix only obvious filler and false starts. When the speaker reads or quotes Scripture, write the words as spoken and spell the reference in the standard form (for example "Romans 8:28"). If a word or phrase cannot be made out, write [unclear] rather than guessing. Do not add, correct or comment on anything.

Return plain text only, with no headings, commentary or markdown.${guide}`;
}
