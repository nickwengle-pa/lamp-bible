"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Bookmark, Check, PenLine } from "lucide-react";

/**
 * Keeps the reader's journal draft for the selected day.
 *
 * The draft resets only when the day changes, or when the saved text changes
 * while nothing unsaved is typed. A save of some other part of the plan (a
 * candle, Mark complete) can no longer wipe what the reader is typing.
 */
export function useJournalDraft(dayId: string | undefined, savedText: string) {
  const [draft, setDraftState] = useState(savedText);
  const [dirty, setDirty] = useState(false);
  const dayRef = useRef(dayId);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (dayRef.current !== dayId) {
      dayRef.current = dayId;
      dirtyRef.current = false;
      setDirty(false);
      setDraftState(savedText);
      return;
    }
    if (!dirtyRef.current) setDraftState(savedText);
  }, [dayId, savedText]);

  const setDraft = useCallback((text: string) => {
    dirtyRef.current = true;
    setDirty(true);
    setDraftState(text);
  }, []);

  /** Call after a successful save of `text`; stays dirty if the reader kept typing. */
  const markSaved = useCallback((text: string) => {
    setDraftState((current) => {
      if (current.trim() === text.trim()) {
        dirtyRef.current = false;
        setDirty(false);
      }
      return current;
    });
  }, []);

  return { draft, setDraft, dirty, markSaved };
}

interface PlanJournalCardProps {
  textareaId: string;
  draft: string;
  dirty: boolean;
  onDraftChange: (text: string) => void;
  onSave: () => void;
  saving: boolean;
  justSaved: boolean;
  error: string | null;
  disabled?: boolean;
  placeholder?: string;
  library?: {
    onSave: () => void;
    saving: boolean;
    /** A note from this day already exists in the Study Library. */
    exists: boolean;
    justSaved: boolean;
    error: string | null;
  };
}

export function PlanJournalCard({
  textareaId,
  draft,
  dirty,
  onDraftChange,
  onSave,
  saving,
  justSaved,
  error,
  disabled = false,
  placeholder = "Write a short prayer, reflection, or gratitude...",
  library,
}: PlanJournalCardProps) {
  return (
    <div className="rounded-2xl p-3.5 bg-[#FAF7F2] dark:bg-[#161310] border border-[#E6DCCB] dark:border-[#2C2620] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={textareaId}
          className="text-[11px] font-bold uppercase tracking-wider text-[#6B635B] dark:text-[#B5ABA0] inline-flex items-center gap-1.5"
        >
          <PenLine className="w-3.5 h-3.5 text-[#9A6B24] dark:text-[#DFB164]" />
          <span>Your Journal</span>
        </label>
        <span aria-live="polite" className="text-[11px] font-semibold">
          {error ? null : justSaved && !dirty ? (
            <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
              <Check className="w-3 h-3" /> Saved
            </span>
          ) : dirty ? (
            <span className="text-[#8C7A65] dark:text-[#A89B8C]">Not saved yet</span>
          ) : null}
        </span>
      </div>
      <textarea
        id={textareaId}
        rows={2}
        maxLength={4000}
        value={draft}
        disabled={disabled}
        onChange={(e) => onDraftChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#322C26] bg-[#FDFCFA] dark:bg-[#1D1A17] px-3 py-2 text-base sm:text-sm text-[#1C1917] dark:text-[#F5F0E8] focus:outline-none focus:ring-2 focus:ring-[#B88435]/40 disabled:opacity-60"
      />
      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400 inline-flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>Your journal was not saved. {error}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || disabled}
          className="px-3 py-1.5 rounded-xl bg-[#EFE7D8] hover:bg-[#E5D9C3] dark:bg-[#2A241E] dark:hover:bg-[#352E26] text-[#5F4114] dark:text-[#E6C78B] text-xs font-semibold transition disabled:opacity-60"
        >
          {saving ? "Saving..." : error ? "Try again" : "Save Note"}
        </button>

        {library && (
          <button
            type="button"
            onClick={library.onSave}
            disabled={library.saving || disabled}
            className="px-3 py-1.5 rounded-xl border border-[#DFC9A3] dark:border-[#463722] text-[#7B531A] dark:text-[#DFB164] hover:bg-[#FAF4E8] dark:hover:bg-[#241D14] text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60"
          >
            {library.justSaved ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Saved to Study Library</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" />
                <span>
                  {library.saving
                    ? "Saving..."
                    : library.exists
                      ? "Update in Study Library"
                      : "Save to Study Library"}
                </span>
              </>
            )}
          </button>
        )}
      </div>
      {library?.error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {library.error}
        </p>
      )}
    </div>
  );
}
