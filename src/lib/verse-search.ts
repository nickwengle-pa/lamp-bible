/**
 * Offline "find a verse" search.
 *
 * Searches the whole Bible on the device from two public-domain texts (BSB and
 * KJV, built by scripts/build-search-data.mjs into public/search/). Matching is
 * forgiving on purpose, because people search from memory:
 *   - partial words ("shephe" finds "shepherd")
 *   - typos ("shepard", "rightousness")
 *   - word endings ("love" finds "loved", "loveth")
 *   - missing or extra words, and words in any order
 *   - old wording: "thy word is a lamp unto my feet" matches through the KJV
 * Results are ranked: verses holding the words as a phrase come first, then
 * verses holding most of the words, rarer words counting for more.
 */
import { BIBLE_BOOKS } from "./bible-books";

export type SearchTranslation = "bsb" | "kjv";

export interface SearchTextFile {
  id: SearchTranslation;
  /** counts[book][chapter - 1] = number of verses in that chapter */
  counts: number[][];
  /** every verse in canonical order */
  text: string[];
}

export interface VerseSearchIndex {
  size: number;
  book: Uint8Array;
  chapter: Uint16Array;
  verse: Uint16Array;
  texts: Partial<Record<SearchTranslation, string[]>>;
  words: string[];
  vocab: Map<string, number>;
  /** stem -> word ids sharing that stem */
  stems: Map<string, number[]>;
  /** word id -> sorted verse indexes containing it (in any loaded text) */
  postings: Int32Array[];
  /** word id -> inverse document frequency */
  idf: Float32Array;
}

export type SearchScope =
  | { kind: "all" }
  | { kind: "ot" }
  | { kind: "nt" }
  | { kind: "book"; book: number };

export interface SearchHit {
  /** verse index into the corpus */
  index: number;
  score: number;
}

export interface SearchOutcome {
  query: string;
  /** hits inside the scope, best first */
  hits: SearchHit[];
  /** number of hits per book index, before the scope is applied */
  bookCounts: Map<number, number>;
  /** total hits before the scope is applied */
  totalAllBooks: number;
}

export interface VerseResultView {
  index: number;
  bookName: string;
  chapter: number;
  verse: number;
  reference: string;
  translation: SearchTranslation;
  text: string;
  /** [start, end) character ranges in text to highlight */
  highlights: Array<[number, number]>;
}

const NT_FIRST_BOOK = 39;
const RERANK_WINDOW = 400;

/* ---------- text normalisation ---------- */

/** Lowercase words with apostrophes dropped ("God’s" -> "gods"). */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’‘]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Words of a verse with their character positions, for highlighting. */
function tokenizeWithPositions(text: string): Array<{ word: string; start: number; end: number }> {
  const out: Array<{ word: string; start: number; end: number }> = [];
  const re = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push({
      word: m[0].toLowerCase().replace(/['’]/g, ""),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

const SUFFIXES = ["ingly", "eth", "est", "ing", "edst", "ed", "es", "ly", "s"];

/** A deliberately rough stem so "love", "loved", "loveth", "loving" meet. */
export function stem(word: string): string {
  if (word.length <= 3) return word;
  for (const suffix of SUFFIXES) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      let base = word.slice(0, -suffix.length);
      // "loving" -> "lov", "loved" -> "lov", "love" -> "lov"
      if (base.endsWith("e")) base = base.slice(0, -1);
      // "sinned" -> "sinn" -> "sin"
      if (base.length > 3 && base[base.length - 1] === base[base.length - 2]) {
        base = base.slice(0, -1);
      }
      return base;
    }
  }
  return word.endsWith("e") ? word.slice(0, -1) : word;
}

/** Damerau-Levenshtein distance, giving up once it passes max. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = b.length;
  let prevPrev = new Array<number>(n + 1).fill(0);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let cur = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prevPrev[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prevPrev, prev, cur] = [prev, cur, prevPrev];
  }
  return prev[n];
}

/* ---------- index ---------- */

export function buildSearchIndex(files: SearchTextFile[]): VerseSearchIndex {
  if (files.length === 0) throw new Error("No search text loaded");
  const counts = files[0].counts;
  const size = files[0].text.length;

  const book = new Uint8Array(size);
  const chapter = new Uint16Array(size);
  const verse = new Uint16Array(size);
  let i = 0;
  counts.forEach((chapters, b) => {
    chapters.forEach((verseCount, c) => {
      for (let v = 1; v <= verseCount; v++, i++) {
        book[i] = b;
        chapter[i] = c + 1;
        verse[i] = v;
      }
    });
  });
  if (i !== size) throw new Error("Search data is inconsistent");

  const vocab = new Map<string, number>();
  const words: string[] = [];
  const lists: number[][] = [];
  const lastSeen: number[] = [];
  const texts: Partial<Record<SearchTranslation, string[]>> = {};

  for (const file of files) {
    if (file.text.length !== size) throw new Error(`${file.id} does not line up`);
    texts[file.id] = file.text;
    for (let v = 0; v < size; v++) {
      for (const w of tokenize(file.text[v])) {
        let id = vocab.get(w);
        if (id === undefined) {
          id = words.length;
          vocab.set(w, id);
          words.push(w);
          lists.push([]);
          lastSeen.push(-1);
        }
        if (lastSeen[id] !== v) {
          lastSeen[id] = v;
          lists[id].push(v); // verses are visited in order, so lists stay sorted
        }
      }
    }
  }

  const postings = lists.map((l) => Int32Array.from(l));
  const idf = new Float32Array(words.length);
  for (let w = 0; w < words.length; w++) {
    idf[w] = Math.log(1 + size / postings[w].length);
  }
  const stems = new Map<string, number[]>();
  words.forEach((w, id) => {
    const s = stem(w);
    const list = stems.get(s);
    if (list) list.push(id);
    else stems.set(s, [id]);
  });

  return { size, book, chapter, verse, texts, words, vocab, stems, postings, idf };
}

/* ---------- query ---------- */

interface TokenMatch {
  token: string;
  /** word id -> match quality 0..1 */
  words: Map<number, number>;
  /** best score this token could add (idf of its best exact-ish word) */
  weight: number;
}

function matchToken(index: VerseSearchIndex, token: string, isLast: boolean): TokenMatch {
  const words = new Map<number, number>();
  const put = (id: number, q: number) => {
    if ((words.get(id) ?? 0) < q) words.set(id, q);
  };

  const exact = index.vocab.get(token);
  if (exact !== undefined) put(exact, 1);

  // same stem: love / loved / loveth / loving
  if (token.length >= 3) {
    for (const id of index.stems.get(stem(token)) ?? []) put(id, 0.9);
  }

  // still typing, or a shortened word: "shep" -> shepherd
  const prefixMin = isLast ? 2 : 3;
  if (token.length >= prefixMin) {
    const found: number[] = [];
    let maxDf = 1;
    index.words.forEach((w, id) => {
      if (w.length > token.length && w.startsWith(token)) {
        found.push(id);
        maxDf = Math.max(maxDf, index.postings[id].length);
      }
    });
    // common completions first: "shephe" means shepherd more than Shepher
    const base = isLast ? 0.75 : 0.65;
    for (const id of found) put(id, base + 0.1 * Math.sqrt(index.postings[id].length / maxDf));
  }

  // typos: one slip in a short word, two in a long one
  if (token.length >= 4) {
    const max = token.length >= 7 ? 2 : 1;
    index.words.forEach((w, id) => {
      if (words.has(id) || Math.abs(w.length - token.length) > max) return;
      // typos rarely change the first letter; skipping those keeps this fast
      if (w[0] !== token[0] && w[1] !== token[1]) return;
      const d = editDistance(token, w, max);
      if (d <= max) put(id, d === 1 ? 0.7 : 0.55);
    });
  }

  // The token's weight is the idf of the word it most likely means: the word
  // itself when it exists, otherwise its most common close match. Rare prefix
  // or typo matches must not raise the bar ("the" also prefixes "thessalonica").
  let weight = 0;
  if (exact !== undefined) {
    weight = index.idf[exact];
  } else {
    let bestDf = -1;
    words.forEach((q, id) => {
      const df = index.postings[id].length * q;
      if (df > bestDf) {
        bestDf = df;
        weight = index.idf[id];
      }
    });
  }
  return { token, words, weight };
}

function inScope(index: VerseSearchIndex, v: number, scope: SearchScope): boolean {
  switch (scope.kind) {
    case "all":
      return true;
    case "ot":
      return index.book[v] < NT_FIRST_BOOK;
    case "nt":
      return index.book[v] >= NT_FIRST_BOOK;
    case "book":
      return index.book[v] === scope.book;
  }
}

/** Matches of every query token within one verse text. */
function analyzeText(
  index: VerseSearchIndex,
  text: string,
  matches: TokenMatch[]
): { score: number; highlights: Array<[number, number]> } {
  const toks = tokenizeWithPositions(text);
  // positions[t] = verse word positions matching query token t, with quality
  const positions: Array<Array<{ pos: number; q: number }>> = matches.map(() => []);
  toks.forEach((tok, pos) => {
    const id = index.vocab.get(tok.word);
    if (id === undefined) return;
    matches.forEach((m, t) => {
      const q = m.words.get(id);
      if (q !== undefined) positions[t].push({ pos, q: q * m.weight });
    });
  });

  let gained = 0;
  let possible = 0;
  matches.forEach((m, t) => {
    possible += m.weight;
    let best = 0;
    for (const p of positions[t]) best = Math.max(best, p.q);
    gained += Math.min(best, m.weight);
  });
  const coverage = possible > 0 ? gained / possible : 0;

  // phrase: how many neighbouring query words sit next to each other here
  let adjacent = 0;
  for (let t = 0; t + 1 < matches.length; t++) {
    let best = 0;
    for (const a of positions[t]) {
      for (const b of positions[t + 1]) {
        if (b.pos === a.pos + 1) best = 1;
        else if (b.pos === a.pos + 2 && best < 0.5) best = 0.5;
      }
    }
    adjacent += best;
  }
  const phrase = matches.length > 1 ? adjacent / (matches.length - 1) : 0;
  // a slight lift for shorter verses, where the words are more central
  const brevity = 0.05 * Math.max(0, 1 - toks.length / 60);

  // Mark the words that carry the match: the less common ones, then the
  // common words ("a", "is", "the") only where they join onto those as part of
  // the phrase, so "Thy word is a lamp" lights up but a stray "a" does not.
  const commonWeight = Math.log(1 + 20); // in more than about 1 verse in 20
  const tokenAt = new Map<number, number>(); // verse position -> query token
  positions.forEach((list, t) => list.forEach((p) => {
    if (!tokenAt.has(p.pos)) tokenAt.set(p.pos, t);
  }));
  const marked = new Set<number>();
  tokenAt.forEach((t, pos) => {
    if (matches[t].weight > commonWeight) marked.add(pos);
  });
  for (const start of [...marked]) {
    // grow right while the next query word follows in the verse
    for (let pos = start, t = tokenAt.get(start)!; ; ) {
      const nt = tokenAt.get(pos + 1);
      if (nt !== t + 1) break;
      marked.add(++pos);
      t = nt;
    }
    for (let pos = start, t = tokenAt.get(start)!; ; ) {
      const pt = tokenAt.get(pos - 1);
      if (pt !== t - 1) break;
      marked.add(--pos);
      t = pt;
    }
  }
  const highlights: Array<[number, number]> = [];
  [...marked]
    .sort((a, b) => a - b)
    .forEach((pos) => {
      const { start, end } = toks[pos];
      const last = highlights[highlights.length - 1];
      // join neighbouring words into one mark when only spaces sit between
      if (last && /^\s*$/.test(text.slice(last[1], start))) last[1] = end;
      else highlights.push([start, end]);
    });

  return { score: coverage + 0.6 * phrase + brevity, highlights };
}

function prepareQuery(index: VerseSearchIndex, query: string): TokenMatch[] {
  const tokens = tokenize(query).slice(0, 16);
  const matches = tokens.map((t, i) => matchToken(index, t, i === tokens.length - 1));
  // A word that matches nothing at all is a slip we cannot place; leave it out
  // rather than letting it sink every verse.
  const known = matches.filter((m) => m.words.size > 0);
  return known.length > 0 ? known : matches;
}

export function searchVerses(
  index: VerseSearchIndex,
  query: string,
  scope: SearchScope = { kind: "all" }
): SearchOutcome {
  const matches = prepareQuery(index, query);
  const empty: SearchOutcome = { query, hits: [], bookCounts: new Map(), totalAllBooks: 0 };
  if (matches.length === 0) return empty;

  // per-token best quality*idf for each verse
  const totalWeight = matches.reduce((s, m) => s + m.weight, 0);
  const gained = new Float32Array(index.size);
  const matchedTokens = new Uint8Array(index.size);
  const tokenBest = new Float32Array(index.size);
  const touched: number[] = [];

  for (const m of matches) {
    tokenBest.fill(0);
    const seen: number[] = [];
    m.words.forEach((q, id) => {
      const s = q * m.weight;
      for (const v of index.postings[id]) {
        if (tokenBest[v] === 0) seen.push(v);
        if (s > tokenBest[v]) tokenBest[v] = s;
      }
    });
    for (const v of seen) {
      if (matchedTokens[v] === 0) touched.push(v);
      matchedTokens[v]++;
      gained[v] += Math.min(tokenBest[v], m.weight);
    }
  }

  const n = matches.length;
  const needTokens = n <= 2 ? n : Math.ceil(n * 0.6);
  const candidates: SearchHit[] = [];
  for (const v of touched) {
    const coverage = gained[v] / totalWeight;
    if (matchedTokens[v] >= needTokens && coverage >= 0.5) {
      candidates.push({ index: v, score: coverage });
    }
  }

  const bookCounts = new Map<number, number>();
  for (const c of candidates) {
    const b = index.book[c.index];
    bookCounts.set(b, (bookCounts.get(b) ?? 0) + 1);
  }

  const scoped = candidates.filter((c) => inScope(index, c.index, scope));
  scoped.sort((a, b) => b.score - a.score || a.index - b.index);

  // Rerank the best few hundred by phrase order, in whichever text fits better.
  const head = scoped.slice(0, RERANK_WINDOW).map((hit) => {
    let best = 0;
    for (const text of Object.values(index.texts)) {
      if (text) best = Math.max(best, analyzeText(index, text[hit.index], matches).score);
    }
    return { index: hit.index, score: best };
  });
  head.sort((a, b) => b.score - a.score || a.index - b.index);

  return {
    query,
    hits: head.concat(scoped.slice(RERANK_WINDOW)),
    bookCounts,
    totalAllBooks: candidates.length,
  };
}

/** Text, reference and highlights for one hit, in the text that fits best. */
export function describeHit(
  index: VerseSearchIndex,
  query: string,
  verseIndex: number,
  preferred: SearchTranslation = "bsb"
): VerseResultView {
  const matches = prepareQuery(index, query);
  const order: SearchTranslation[] = preferred === "bsb" ? ["bsb", "kjv"] : ["kjv", "bsb"];
  let chosen: { t: SearchTranslation; score: number; highlights: Array<[number, number]> } | null =
    null;
  for (const t of order) {
    const text = index.texts[t]?.[verseIndex];
    if (!text) continue;
    const r = analyzeText(index, text, matches);
    // prefer the reader's usual text unless the other is clearly the one they mean
    if (!chosen || r.score > chosen.score + 0.15) chosen = { t, ...r };
  }
  const t = chosen?.t ?? "bsb";
  const bookName = BIBLE_BOOKS[index.book[verseIndex]]?.name ?? "";
  const chapter = index.chapter[verseIndex];
  const verse = index.verse[verseIndex];
  return {
    index: verseIndex,
    bookName,
    chapter,
    verse,
    // one verse of the Psalms is "Psalm 23:1"
    reference: `${bookName === "Psalms" ? "Psalm" : bookName} ${chapter}:${verse}`,
    translation: t,
    text: index.texts[t]?.[verseIndex] ?? "",
    highlights: chosen?.highlights ?? [],
  };
}
