"use client";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, Loader2, Search, X } from "lucide-react";
import { BIBLE_BOOKS, parseScriptureReference } from "@/lib/bible-books";
import {
  SearchScope,
  describeHit,
  searchVerses,
} from "@/lib/verse-search";
import { useVerseSearchIndex } from "@/lib/useVerseSearchIndex";

const PAGE_SIZE = 25;
const EXAMPLES = ["lamp unto my feet", "be still and know", "plans to prosper you", "John 3:16"];

interface VerseSearchModalProps {
  open: boolean;
  onClose: () => void;
  /** Opens a reference such as "Psalms 119:105" in the Bible Reader. */
  onOpenReference: (reference: string) => void;
}

function scopeKey(scope: SearchScope): string {
  return scope.kind === "book" ? `book-${scope.book}` : scope.kind;
}

/** Verse text with the matched words marked. */
function MarkedText({ text, ranges }: { text: string; ranges: Array<[number, number]> }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach(([start, end], i) => {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark
        key={i}
        className="bg-[#F3E2BF] dark:bg-[#4A3A22] text-[#1C1917] dark:text-[#F5F0E8] rounded-[3px] px-0.5 -mx-0.5"
      >
        {text.slice(start, end)}
      </mark>
    );
    at = end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}

export default function VerseSearchModal({ open, onClose, onOpenReference }: VerseSearchModalProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>({ kind: "all" });
  const [shown, setShown] = useState(PAGE_SIZE);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { index, error } = useVerseSearchIndex(open);
  const deferredQuery = useDeferredValue(query.trim());

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  // a new search starts from the top, across the whole Bible
  useEffect(() => {
    setScope({ kind: "all" });
    setShown(PAGE_SIZE);
    listRef.current?.scrollTo({ top: 0 });
  }, [deferredQuery]);

  const outcome = useMemo(() => {
    if (!index || deferredQuery.length < 2) return null;
    return searchVerses(index, deferredQuery, scope);
  }, [index, deferredQuery, scope]);

  const visible = useMemo(() => {
    if (!index || !outcome) return [];
    return outcome.hits.slice(0, shown).map((h) => describeHit(index, outcome.query, h.index));
  }, [index, outcome, shown]);

  // "jn 3 16", "ps 23" -> offer a jump straight to the passage
  const directRef = useMemo(() => {
    const q = query.trim().replace(/^(\d?\s*[a-z]+)\s+(\d+)\s+(\d+)$/i, "$1 $2:$3");
    const parsed = /\d/.test(q) ? parseScriptureReference(q) : null;
    if (!parsed) return null;
    const book = BIBLE_BOOKS.find((b) => b.name === parsed.book);
    if (!book || parsed.chapter > book.chapters) return null;
    return `${parsed.book} ${parsed.chapter}${parsed.verse ? `:${parsed.verse}` : ""}`;
  }, [query]);

  const topBooks = useMemo(() => {
    if (!outcome) return [];
    return [...outcome.bookCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 8);
  }, [outcome]);

  const testamentCounts = useMemo(() => {
    let ot = 0;
    let nt = 0;
    outcome?.bookCounts.forEach((n, b) => {
      if (b < 39) ot += n;
      else nt += n;
    });
    return { ot, nt };
  }, [outcome]);

  if (!open) return null;

  const open_ = (reference: string) => {
    onOpenReference(reference);
    onClose();
  };

  const chip = (key: SearchScope, label: string, count: number) => {
    const active = scopeKey(scope) === scopeKey(key);
    return (
      <button
        key={scopeKey(key)}
        type="button"
        onClick={() => {
          setScope(key);
          setShown(PAGE_SIZE);
          listRef.current?.scrollTo({ top: 0 });
        }}
        aria-pressed={active}
        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
          active
            ? "bg-[#1C1917] text-[#FAF7F2] border-[#1C1917] dark:bg-[#DFB164] dark:text-[#141210] dark:border-[#DFB164]"
            : "bg-[#FDFCFA] dark:bg-[#1D1A17] text-[#574F47] dark:text-[#BDB4AA] border-[#E6DCCB] dark:border-[#322C26] hover:border-[#B88435]"
        }`}
      >
        {label} <span className={active ? "opacity-70" : "text-[#9C9288]"}>{count.toLocaleString()}</span>
      </button>
    );
  };

  const loading = !index && !error;
  const tooShort = deferredQuery.length < 2;
  const scopedTotal = outcome?.hits.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-[60] flex sm:items-start sm:justify-center bg-black/40 backdrop-blur-sm sm:pt-[8vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Search the Bible"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[80vh] sm:max-w-2xl sm:rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] sm:border border-[#E6DCCB] dark:border-[#2A2520] shadow-2xl flex flex-col overflow-hidden">
        {/* Search field */}
        <div className="px-3.5 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-3.5 pb-3 border-b border-[#E6DCCB] dark:border-[#2A2520]">
          <div className="flex items-center gap-2">
            <label className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#DFD5C5] dark:border-[#322C26] focus-within:border-[#B88435] focus-within:ring-2 focus-within:ring-[#B88435]/20">
              <Search className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164] shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  if (directRef) open_(directRef);
                  else if (visible[0]) open_(visible[0].reference);
                }}
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Type any words you remember"
                aria-label="Words from a verse, or a reference"
                className="flex-1 min-w-0 bg-transparent text-[16px] text-[#1C1917] dark:text-[#F5F0E8] placeholder:text-[#9C9288] outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="p-0.5 rounded-md text-[#9C9288] hover:text-[#574F47]"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </label>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-2 rounded-xl text-sm font-medium text-[#6B635B] dark:text-[#A39A90] hover:bg-[#F2ECE1] dark:hover:bg-[#25201B]"
            >
              Close
            </button>
          </div>

          {outcome && outcome.totalAllBooks > 0 && (
            <div className="mt-3 -mx-3.5 px-3.5 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {chip({ kind: "all" }, "All", outcome.totalAllBooks)}
              {testamentCounts.ot > 0 && testamentCounts.nt > 0 && (
                <>
                  {chip({ kind: "ot" }, "Old Testament", testamentCounts.ot)}
                  {chip({ kind: "nt" }, "New Testament", testamentCounts.nt)}
                </>
              )}
              {topBooks.length > 1 &&
                topBooks.map(([b, n]) => chip({ kind: "book", book: b }, BIBLE_BOOKS[b].name, n))}
            </div>
          )}
        </div>

        {/* Results */}
        <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {directRef && (
            <button
              type="button"
              onClick={() => open_(directRef)}
              className="w-full flex items-center gap-3 px-4 py-3.5 border-b border-[#E6DCCB] dark:border-[#2A2520] text-left hover:bg-[#F2ECE1] dark:hover:bg-[#1D1A17]"
            >
              <span className="h-8 w-8 rounded-lg bg-[#1C1917] dark:bg-[#DFB164] text-[#FAF7F2] dark:text-[#141210] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                  Go to {directRef}
                </span>
                <span className="block text-xs text-[#786F66] dark:text-[#9C9288]">Open in the Bible Reader</span>
              </span>
              <ArrowRight className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164]" />
            </button>
          )}

          {error && (
            <p className="px-5 py-8 text-sm text-center text-[#7F1D1D] dark:text-rose-300">
              {error}. Check your connection and open search again.
            </p>
          )}

          {loading && !tooShort && (
            <p className="px-5 py-10 flex items-center justify-center gap-2 text-sm text-[#786F66] dark:text-[#9C9288]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Getting the Bible ready to search
            </p>
          )}

          {tooShort && !directRef && (
            <div className="px-5 py-8">
              <p className="font-serif text-lg font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                Find a verse from a few words
              </p>
              <p className="mt-1 text-sm text-[#6B635B] dark:text-[#A39A90] leading-relaxed">
                Partial words, typos and old King James wording all work. You can also type a reference.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setQuery(ex);
                      inputRef.current?.focus();
                    }}
                    className="px-3 py-1.5 rounded-full text-sm border border-[#E6DCCB] dark:border-[#322C26] bg-[#FDFCFA] dark:bg-[#1D1A17] text-[#574F47] dark:text-[#BDB4AA] hover:border-[#B88435]"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          )}

          {outcome && (
            <>
              <p className="px-4 pt-3 pb-1 text-xs text-[#786F66] dark:text-[#9C9288]" aria-live="polite">
                {scopedTotal === 0
                  ? directRef
                    ? ""
                    : "No verses match. Try fewer or different words."
                  : `${scopedTotal.toLocaleString()} ${scopedTotal === 1 ? "verse" : "verses"}${
                      scope.kind === "book" ? ` in ${BIBLE_BOOKS[scope.book].name}` : scope.kind === "ot" ? " in the Old Testament" : scope.kind === "nt" ? " in the New Testament" : ""
                    }, closest match first`}
              </p>
              <ul>
                {visible.map((r) => (
                  <li key={r.index}>
                    <button
                      type="button"
                      onClick={() => open_(r.reference)}
                      className="w-full text-left px-4 py-3 border-b border-[#EFE7DA] dark:border-[#221E1A] hover:bg-[#F2ECE1] dark:hover:bg-[#1D1A17] transition"
                    >
                      <span className="flex items-baseline gap-2">
                        <span className="font-serif text-[15px] font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                          {r.reference}
                        </span>
                        <span className="text-[10px] font-medium text-[#9C9288]">{r.translation.toUpperCase()}</span>
                      </span>
                      <span className="mt-0.5 block text-[14px] leading-relaxed text-[#4A433C] dark:text-[#C9C0B5]">
                        <MarkedText text={r.text} ranges={r.highlights} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {scopedTotal > shown && (
                <div className="px-4 py-4">
                  <button
                    type="button"
                    onClick={() => setShown((n) => n + PAGE_SIZE)}
                    className="w-full py-2.5 rounded-xl border border-[#DFD5C5] dark:border-[#322C26] bg-[#FDFCFA] dark:bg-[#1D1A17] text-sm font-medium text-[#574F47] dark:text-[#BDB4AA] hover:border-[#B88435]"
                  >
                    Show more ({(scopedTotal - shown).toLocaleString()} left)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
