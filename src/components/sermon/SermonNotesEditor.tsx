"use client";

import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Highlighter,
  Heading,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  BookmarkPlus,
} from "lucide-react";
import { richHtmlToPlainText, sanitizeRichNoteHtml } from "@/lib/rich-text";

export interface SermonNotesEditorHandle {
  /** Replaces the whole note (recovery, reset after saving). */
  setHtml: (html: string) => void;
}

interface SermonNotesEditorProps {
  placeholder?: string;
  /** Label for the timestamp button, e.g. "12:34". */
  timestampLabel: string;
  onChange: (value: { html: string; plainText: string }) => void;
}

const HIGHLIGHT_HEX = "#fde68a";

/**
 * The live sermon notes box: a small formatting bar over a contentEditable
 * area. It saves the same safe HTML the Library's journal editor uses, so
 * bold, highlights and lists carry straight into the saved study note.
 */
const SermonNotesEditor = forwardRef<SermonNotesEditorHandle, SermonNotesEditorProps>(
  function SermonNotesEditor({ placeholder, timestampLabel, onChange }, ref) {
    const editorRef = useRef<HTMLDivElement | null>(null);
    const [active, setActive] = useState<Record<string, boolean>>({});

    const emit = useCallback((typed = false) => {
      const el = editorRef.current;
      if (!el) return;
      const html = sanitizeRichNoteHtml(el.innerHTML.replace(/\u200b/g, ""), 50000);
      // Everything deleted: drop the leftover empty line so the hint returns.
      if (typed && !html && /^(<(p|div)>)?(<br>)?(<\/(p|div)>)?$/i.test(el.innerHTML.trim())) {
        el.innerHTML = "";
      }
      onChange({ html, plainText: richHtmlToPlainText(html) });
    }, [onChange]);

    const refreshActive = useCallback(() => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return;
      const state = (cmd: string) => {
        try {
          return document.queryCommandState(cmd);
        } catch {
          return false;
        }
      };
      let block = "";
      let back = "";
      try {
        block = String(document.queryCommandValue("formatBlock") || "").toLowerCase();
        back = String(document.queryCommandValue("backColor") || "").toLowerCase();
      } catch {
        // ignore
      }
      setActive({
        bold: state("bold"),
        italic: state("italic"),
        underline: state("underline"),
        ul: state("insertUnorderedList"),
        ol: state("insertOrderedList"),
        heading: block.includes("h3"),
        quote: block.includes("blockquote"),
        highlight: back.includes("253, 230, 138") || back.includes(HIGHLIGHT_HEX),
      });
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        setHtml: (html: string) => {
          const el = editorRef.current;
          if (el) el.innerHTML = sanitizeRichNoteHtml(html, 50000);
          setActive({});
        },
      }),
      []
    );

    /** Puts the caret in the editor (at the end) when it isn't there already. */
    const ensureCaret = (): boolean => {
      const el = editorRef.current;
      if (!el) return false;
      const sel = window.getSelection();
      const inside = Boolean(sel && sel.rangeCount > 0 && el.contains(sel.anchorNode));
      // Block formats (Heading, Quote) need a paragraph to act on, and an
      // empty box has none yet.
      const empty = !el.textContent?.trim() && !el.querySelector("li,h3,blockquote");
      if (empty) el.innerHTML = "<p><br></p>";
      if (!inside || empty) {
        el.focus();
        const range = document.createRange();
        range.selectNodeContents(empty ? (el.firstChild as Node) : el);
        range.collapse(empty);
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      return inside;
    };

    const run = (command: string, value?: string) => {
      ensureCaret();
      try {
        document.execCommand(command, false, value);
      } catch {
        // unsupported command: ignore
      }
      emit();
      refreshActive();
    };

    const toggleBlock = (tag: "h3" | "blockquote", isOn: boolean) =>
      run("formatBlock", isOn ? "<p>" : `<${tag}>`);

    const insertOnOwnLine = (text: string) => {
      const el = editorRef.current;
      if (!el) return;
      const wasInside = ensureCaret();
      try {
        if (!wasInside && el.textContent?.trim()) {
          document.execCommand("insertParagraph");
        }
        document.execCommand("insertText", false, text);
      } catch {
        el.append(text);
      }
      emit();
    };

    const tools: {
      id: string;
      label: string;
      icon: React.ReactNode;
      onClick: () => void;
    }[] = [
      { id: "bold", label: "Bold", icon: <Bold className="w-4 h-4" />, onClick: () => run("bold") },
      { id: "italic", label: "Italic", icon: <Italic className="w-4 h-4" />, onClick: () => run("italic") },
      { id: "underline", label: "Underline", icon: <Underline className="w-4 h-4" />, onClick: () => run("underline") },
      {
        id: "highlight",
        label: "Highlight",
        icon: <Highlighter className="w-4 h-4" />,
        onClick: () => {
          const value = active.highlight ? "transparent" : HIGHLIGHT_HEX;
          ensureCaret();
          const sel = window.getSelection();
          const anchor = sel?.anchorNode;
          const start = anchor?.nodeType === 1 ? (anchor as Element) : anchor?.parentElement;
          const span = start?.closest<HTMLElement>('span[style*="background"]');
          if (active.highlight && sel?.isCollapsed && span && editorRef.current?.contains(span)) {
            // Typing on after a highlight: step the caret out of it. (Browsers
            // ignore "no highlight" for a bare caret.) The marker is invisible
            // and is stripped before the note is saved.
            const marker = document.createTextNode("\u200b");
            span.parentNode?.insertBefore(marker, span.nextSibling);
            const range = document.createRange();
            range.setStart(marker, 1);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
            setActive((a) => ({ ...a, highlight: false }));
            return;
          }
          try {
            if (!document.execCommand("hiliteColor", false, value)) {
              document.execCommand("backColor", false, value);
            }
          } catch {
            // ignore
          }
          emit();
          refreshActive();
        },
      },
      {
        id: "heading",
        label: "Heading",
        icon: <Heading className="w-4 h-4" />,
        onClick: () => toggleBlock("h3", Boolean(active.heading)),
      },
      { id: "ul", label: "Bullet List", icon: <List className="w-4 h-4" />, onClick: () => run("insertUnorderedList") },
      { id: "ol", label: "Numbered List", icon: <ListOrdered className="w-4 h-4" />, onClick: () => run("insertOrderedList") },
      {
        id: "check",
        label: "Checkbox",
        icon: <CheckSquare className="w-4 h-4" />,
        onClick: () => insertOnOwnLine("☐ "),
      },
      {
        id: "quote",
        label: "Quote",
        icon: <Quote className="w-4 h-4" />,
        onClick: () => toggleBlock("blockquote", Boolean(active.quote)),
      },
    ];

    return (
      <div className="rounded-2xl border border-[#DFD5C5] dark:border-[#36302A] bg-[#FAF7F2] dark:bg-[#141210] focus-within:ring-2 focus-within:ring-[#B88435]/40">
        <div
          role="toolbar"
          aria-label="Note Formatting"
          className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-[#E6DCCB] dark:border-[#2F2A24]"
        >
          {tools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              title={tool.label}
              aria-label={tool.label}
              aria-pressed={active[tool.id] ? true : undefined}
              // Keep the keyboard open and the selection in place on phones.
              onPointerDown={(e) => e.preventDefault()}
              onClick={tool.onClick}
              className={`shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-lg transition ${
                active[tool.id]
                  ? "bg-[#F1DDB6] text-[#5F4114] dark:bg-[#4B3A23] dark:text-[#F0D7A6]"
                  : "text-[#574F47] dark:text-[#C9BFB3] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]"
              }`}
            >
              {tool.icon}
            </button>
          ))}
                    <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => insertOnOwnLine(`[${timestampLabel}] `)}
            className="shrink-0 ml-auto h-9 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-[#9A6B24] dark:text-[#DFB164] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition"
          >
            <BookmarkPlus className="w-4 h-4" />
            Timestamp {timestampLabel}
          </button>
        </div>
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Your Notes"
          data-placeholder={placeholder}
          onInput={() => {
            emit(true);
            refreshActive();
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey) return;
            // A highlight ends with its line, so the next note starts clean.
            window.setTimeout(() => {
              const el = editorRef.current;
              const sel = window.getSelection();
              const anchor = sel?.anchorNode;
              if (!el || !sel || !anchor) return;
              const start = anchor.nodeType === 1 ? (anchor as Element) : anchor.parentElement;
              const span = start?.closest<HTMLElement>('span[style*="background"]');
              // The browser copies the highlight onto the new line: take it off.
              if (span && el.contains(span) && !span.textContent) {
                const br = document.createElement("br");
                span.replaceWith(br);
                const range = document.createRange();
                range.setStartBefore(br);
                range.collapse(true);
                sel.removeAllRanges();
                sel.addRange(range);
              }
              refreshActive();
            }, 0);
          }}
          onKeyUp={refreshActive}
          onPointerUp={refreshActive}
          onPaste={(e) => {
            // Paste as plain text so nothing odd comes in from other apps.
            e.preventDefault();
            const text = e.clipboardData.getData("text/plain");
            if (text) document.execCommand("insertText", false, text);
          }}
          className="lamp-rich-note lamp-sermon-notes min-h-[11rem] max-h-[60vh] overflow-y-auto p-4 text-base sm:text-sm text-[#1C1917] dark:text-[#F5F0E8] focus:outline-none"
        />
      </div>
    );
  }
);

export default SermonNotesEditor;
