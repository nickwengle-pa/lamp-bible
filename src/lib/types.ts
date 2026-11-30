export type NoteSourceType = "sermon" | "youtube" | "scan" | "verse" | "manual";

export interface OutlineSection {
  heading: string;
  points: string[];
}

export interface ActionTakeaway {
  id: string;
  text: string;
  completed: boolean;
}

export interface ScriptureRef {
  reference: string;
  context?: string;
}

export interface StudyNote {
  id: string;
  title: string;
  sourceType: NoteSourceType;
  series?: string;
  speaker?: string;
  churchOrChannel?: string;
  sourceUrl?: string;
  thumbnailUrl?: string;
  createdAt: string;
  updatedAt: string;
  pinned?: boolean;
  tags: string[];
  summary: string;
  keyThemes: string[];
  outline: OutlineSection[];
  scriptureReferences: ScriptureRef[];
  actionableTakeaways: ActionTakeaway[];
  reflectionQuestions: string[];
  personalNotes: string;
  personalNotesHtml?: string;
  transcript?: string;
  durationSeconds?: number;
}

export type HighlightColor = "gold" | "sage" | "sky" | "rose";

export interface VerseHighlight {
  key: string; // e.g. "John:15:5"
  book: string;
  chapter: number;
  verse: number;
  color: HighlightColor;
  note?: string;
  noteHtml?: string;
  updatedAt: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  church?: string;
  role: "admin" | "member";
  avatarColor: string;
  createdAt: string;
}

export interface VerseInsight {
  reference: string;
  translation: string;
  verseText: string;
  historicalContext: string;
  intendedAudience: string;
  literaryContext: string;
  keyWordStudy: {
    term: string;
    originalLanguage: string;
    meaning: string;
  }[];
  deeperMeaning: string;
  crossReferences: {
    reference: string;
    connection: string;
  }[];
  lifeApplication: string[];
  prayerPrompt: string;
}

export interface BibleVerse {
  book_id: string;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleChapterResponse {
  reference: string;
  translation_id: string;
  translation_name: string;
  verses: BibleVerse[];
  text: string;
  /** Copyright notice the translation's license requires us to show with the text. */
  copyright?: string;
  /** API.Bible usage-reporting id (FUMS), reported by the client when the text is shown. */
  fumsId?: string;
}

export interface AudioBibleTrack {
  id: string;
  label: string;
  narrator: string;
  url: string;
  source: "esv" | "helloao" | "api-bible";
  dramatized?: boolean;
}

export interface BibleAudioResponse {
  available: boolean;
  reference: string;
  translation: string;
  tracks: AudioBibleTrack[];
  expiresAt?: number;
  reason?: string;
  suggestedStudioTranslations?: string[];
}

export interface BibleBook {
  name: string;
  usfm: string;
  chapters: number;
  testament: "OT" | "NT";
  category: string;
  abbr: string;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: string;
  esvApiKey?: string;
  defaultTranslation: string;
  theme: "light" | "dark";
}

export interface ScanResult {
  detectedReference: string;
  book: string;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
  transcribedText: string;
  summary: string;
  historicalContext: string;
  keyThemes: string[];
  actionableTakeaways: string[];
  reflectionQuestions: string[];
}

export type AdventCandleId = "hope" | "peace" | "joy" | "love" | "christ";

export interface AdventProgress {
  year: number;
  litCandles: AdventCandleId[];
  completedDays: string[];
  reflections: Record<string, string>;
  updatedAt: string;
}
