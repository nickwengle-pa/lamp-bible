"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Youtube,
  Sparkles,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Link2,
  Clock,
  CheckCircle2,
  Scissors,
} from "lucide-react";
import { AppSettings, StudyNote } from "@/lib/types";
import { aiHeaders } from "@/lib/client-api";

interface YouTubeSummarizerViewProps {
  settings: AppSettings;
  existingSeries?: string[];
  onNoteCreated: (note: StudyNote) => void;
  onOpenSettings: () => void;
}

interface PreviewChapter {
  title: string;
  startSeconds: number;
}

interface PreviewMeta {
  videoId: string;
  canonicalUrl: string;
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  hasCaptions?: boolean;
  isRecentLivestream?: boolean;
  urlStartSeconds?: number;
  chapters?: PreviewChapter[];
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

function parseLocalTimestamp(input: string): number | undefined {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return undefined;
  const plain = trimmed.match(/^(\d+)s?$/);
  if (plain) return parseInt(plain[1], 10);
  const parts = trimmed.split(":").map((p) => p.trim());
  if (
    (parts.length === 2 || parts.length === 3) &&
    parts.every((p) => /^\d{1,3}$/.test(p))
  ) {
    const nums = parts.map((p) => parseInt(p, 10));
    return nums.length === 2
      ? nums[0] * 60 + nums[1]
      : nums[0] * 3600 + nums[1] * 60 + nums[2];
  }
  return undefined;
}

export default function YouTubeSummarizerView({
  settings,
  existingSeries = [],
  onNoteCreated,
  onOpenSettings,
}: YouTubeSummarizerViewProps) {
  const [url, setUrl] = useState("");
  const [series, setSeries] = useState("");
  const [focusPrompt, setFocusPrompt] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [manualTranscript, setManualTranscript] = useState("");
  const [showManual, setShowManual] = useState(false);

  const [preview, setPreview] = useState<PreviewMeta | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewTimerRef = useRef<number | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
      }
      previewAbortRef.current?.abort();
    };
  }, []);

  const fetchPreview = async (rawUrl: string) => {
    if (!rawUrl.includes("youtu")) {
      setPreview(null);
      return;
    }
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;

    setLoadingPreview(true);
    try {
      const res = await fetch("/api/ai/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ url: rawUrl, previewOnly: true }),
      });
      if (res.ok) {
        const data = (await res.json()) as { meta?: PreviewMeta };
        const meta = data.meta || null;
        setPreview(meta);
        // Auto-populate Start Time if the pasted URL includes &t=...
        if (meta?.urlStartSeconds && meta.urlStartSeconds > 0) {
          setStartTime((prev) => prev || formatClock(meta.urlStartSeconds!));
        }
      } else {
        setPreview(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setPreview(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    setError(null);
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    const trimmed = nextUrl.trim();
    if (trimmed.length > 15 && trimmed.includes("youtu")) {
      previewTimerRef.current = window.setTimeout(() => {
        void fetchPreview(trimmed);
      }, 320);
    } else {
      setPreview(null);
    }
  };

  const parsedStart = useMemo(() => parseLocalTimestamp(startTime), [startTime]);
  const parsedEnd = useMemo(() => parseLocalTimestamp(endTime), [endTime]);

  const timeRangeSummary = useMemo(() => {
    if (parsedStart === undefined && parsedEnd === undefined) return null;
    const s = parsedStart ?? 0;
    const e = parsedEnd ?? preview?.durationSeconds;
    if (e !== undefined && e <= s) {
      return { valid: false, label: "End time must be after start time" };
    }
    const spanMin = e !== undefined ? Math.max(1, Math.round((e - s) / 60)) : null;
    return {
      valid: true,
      label: `Analyzing ${formatClock(s)} → ${e !== undefined ? formatClock(e) : "end"}${
        spanMin ? ` (~${spanMin} min)` : ""
      }`,
    };
  }, [parsedStart, parsedEnd, preview?.durationSeconds]);

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    if (timeRangeSummary && !timeRangeSummary.valid) {
      setError(timeRangeSummary.label);
      return;
    }

    setGenerating(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/youtube", {
        method: "POST",
        headers: aiHeaders(settings),
        body: JSON.stringify({
          url: url.trim(),
          series: series.trim() || undefined,
          focusPrompt: focusPrompt.trim() || undefined,
          startTime: startTime.trim() || undefined,
          endTime: endTime.trim() || undefined,
          manualTranscript: manualTranscript.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        note?: StudyNote;
        error?: string;
        needsTranscript?: boolean;
      };
      if (!res.ok || !data.note) {
        if (data.needsTranscript) {
          setShowManual(true);
        }
        throw new Error(data.error || "Could not summarize YouTube sermon.");
      }
      onNoteCreated(data.note);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to summarize video.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto pb-16 space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B24] dark:text-[#DFB164]">
          Online Teaching Digest
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight mt-1">
          YouTube Sermon Summarizer
        </h1>
        <p className="text-sm text-[#6B635B] dark:text-[#A39A90] mt-1">
          Missed Sunday service or watching a Bible lecture online? Paste any YouTube link, optionally pick the sermon time frame to skip worship &amp; announcements, and generate a structured study guide.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p>{error}</p>
            {error.toLowerCase().includes("api key") && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-2 text-xs font-semibold underline"
              >
                Open Settings to add your free Gemini API key →
              </button>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={handleSummarize}
        className="rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-5 sm:p-8 shadow-sm space-y-5"
      >
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-[#6B635B] dark:text-[#A39A90] block mb-2">
            YouTube Sermon or Bible Study URL
          </label>
          <div className="relative">
            <Link2 className="w-4 h-4 text-[#8C8278] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/50"
            />
          </div>
        </div>

        {/* Live Video Preview */}
        {loadingPreview && (
          <div className="h-24 rounded-2xl bg-[#F2ECE1]/70 dark:bg-[#141210] animate-pulse" />
        )}

        {preview && !loadingPreview && (
          <div className="rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] p-3.5 space-y-3">
            <div className="flex items-center gap-3.5 sm:gap-4">
              {preview.thumbnailUrl && (
                <div className="relative w-28 h-20 rounded-xl overflow-hidden shrink-0 bg-black/10">
                  <img
                    src={preview.thumbnailUrl}
                    alt={preview.title || "Video thumbnail"}
                    className="w-full h-full object-cover"
                  />
                  {preview.durationSeconds ? (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-semibold tabular-nums">
                      {formatClock(preview.durationSeconds)}
                    </span>
                  ) : null}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    <Youtube className="w-3.5 h-3.5" />
                    Video Ready
                  </span>
                  {preview.hasCaptions ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Captions Ready
                    </span>
                  ) : preview.isRecentLivestream ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                      <Clock className="w-3 h-3" />
                      Livestream still processing on YouTube
                    </span>
                  ) : null}
                </div>
                <p className="font-serif text-base font-semibold line-clamp-2">
                  {preview.title || "YouTube Sermon"}
                </p>
                {preview.author && (
                  <p className="text-xs text-[#6B635B] dark:text-[#A39A90] mt-0.5">
                    {preview.author}
                  </p>
                )}
              </div>
            </div>

            {preview.isRecentLivestream && !preview.hasCaptions && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/60 rounded-xl px-3 py-2 leading-relaxed">
                Heads up: YouTube hasn&apos;t finished generating captions for this brand-new livestream yet (that usually takes a few hours after Sunday service ends). Once captions appear on YouTube it will work automatically — or you can paste a transcript below now.
              </p>
            )}

            {/* Clickable Video Chapters if present in description */}
            {preview.chapters && preview.chapters.length > 0 && (
              <div className="pt-2 border-t border-[#EBE2D3] dark:border-[#2A2520]">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9A6B24] dark:text-[#DFB164] mb-1.5">
                  Detected Chapters (Tap to set Sermon Start):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {preview.chapters.map((ch, idx) => {
                    const nextCh = preview.chapters?.[idx + 1];
                    return (
                      <button
                        key={`${ch.startSeconds}-${ch.title}`}
                        type="button"
                        onClick={() => {
                          setStartTime(formatClock(ch.startSeconds));
                          setEndTime(
                            nextCh ? formatClock(nextCh.startSeconds) : ""
                          );
                        }}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-[#1D1A17] border border-[#DFC9A3] dark:border-[#4A3A22] hover:border-[#9A6B24] text-[11px] font-medium inline-flex items-center gap-1 transition"
                      >
                        <span className="font-mono text-[#9A6B24] dark:text-[#DFB164] font-semibold">
                          {formatClock(ch.startSeconds)}
                        </span>
                        <span className="truncate max-w-[160px]">{ch.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sermon Time Frame Selector (Skip Worship / Announcements) */}
        <div className="rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9A6B24] dark:text-[#DFB164]">
              <Scissors className="w-3.5 h-3.5" />
              Sermon Time Frame (Optional)
            </div>
            {(startTime || endTime) && (
              <button
                type="button"
                onClick={() => {
                  setStartTime("");
                  setEndTime("");
                }}
                className="text-[11px] font-semibold text-[#786F66] hover:text-[#9A6B24] underline"
              >
                Reset to full video
              </button>
            )}
          </div>

          <p className="text-xs text-[#6B635B] dark:text-[#A39A90]">
            Skip worship, countdowns, and announcements on full church livestreams — enter <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[11px]">MM:SS</code> or <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[11px]">H:MM:SS</code>.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="yt-start-time"
                className="text-[11px] font-semibold text-[#574F47] dark:text-[#C9BFB3] block mb-1"
              >
                Start Time
              </label>
              <input
                id="yt-start-time"
                type="text"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="e.g. 32:00"
                className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#1D1A17] px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
              />
            </div>

            <div>
              <label
                htmlFor="yt-end-time"
                className="text-[11px] font-semibold text-[#574F47] dark:text-[#C9BFB3] block mb-1"
              >
                End Time
              </label>
              <input
                id="yt-end-time"
                type="text"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                placeholder={
                  preview?.durationSeconds
                    ? `e.g. ${formatClock(preview.durationSeconds)}`
                    : "e.g. 1:15:00"
                }
                className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#1D1A17] px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
              />
            </div>
          </div>

          {/* Quick Skip Presets for long church livestreams */}
          {(!preview?.durationSeconds || preview.durationSeconds >= 2400) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#786F66] dark:text-[#9C9288] mr-0.5">
                Quick Skip:
              </span>
              {[
                { label: "Skip 20m", start: "20:00", end: "" },
                { label: "Skip 30m", start: "30:00", end: "" },
                { label: "Skip 35m", start: "35:00", end: "" },
                ...(preview?.durationSeconds && preview.durationSeconds > 3000
                  ? [
                      {
                        label: "Last 45m",
                        start: formatClock(Math.max(0, preview.durationSeconds - 2700)),
                        end: formatClock(preview.durationSeconds),
                      },
                    ]
                  : []),
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setStartTime(preset.start);
                    setEndTime(preset.end);
                  }}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#322C26] hover:border-[#B88435] text-[11px] font-medium text-[#574F47] dark:text-[#D1C9BE] transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {timeRangeSummary && (
            <p
              className={`text-xs font-semibold ${
                timeRangeSummary.valid
                  ? "text-[#7B531A] dark:text-[#DFB164]"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {timeRangeSummary.label}
            </p>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1.5">
              Series / Folder (optional)
            </label>
            <input
              type="text"
              list="yt-series-suggestions"
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              placeholder="e.g. Gospel of John"
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
            {existingSeries.length > 0 && (
              <datalist id="yt-series-suggestions">
                {existingSeries.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </div>
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1.5">
              Optional Study Focus
            </label>
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="e.g. Small-group discussion questions"
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
          </div>
        </div>

        {/* Optional Manual Transcript Fallback */}
        <div className="border-t border-[#EFE8DC] dark:border-[#2A2520] pt-3">
          <button
            type="button"
            onClick={() => setShowManual(!showManual)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B635B] dark:text-[#A39A90] hover:text-[#1C1917] dark:hover:text-[#F5F0E8]"
          >
            {showManual ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            Optional: Paste transcript manually (if captions aren&apos;t ready yet)
          </button>
          {showManual && (
            <textarea
              value={manualTranscript}
              onChange={(e) => setManualTranscript(e.target.value)}
              rows={5}
              placeholder="Paste the sermon transcript here..."
              className="mt-2.5 w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-[#FAF7F2] dark:bg-[#141210] p-3.5 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={generating || !url.trim()}
          className="w-full py-3.5 rounded-2xl bg-[#9A6B24] hover:bg-[#7B531A] text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-45"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {timeRangeSummary?.valid
                ? `${timeRangeSummary.label}...`
                : "Analyzing Sermon & Extracting Scripture..."}
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Structured Sermon Notes
            </>
          )}
        </button>
      </form>

      {/* Helpful info strip */}
      <div className="grid sm:grid-cols-3 gap-3 text-xs text-[#6B635B] dark:text-[#A39A90]">
        <div className="rounded-2xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-4">
          <p className="font-semibold text-[#1C1917] dark:text-[#F5F0E8] mb-1">
            Trim Church Livestreams
          </p>
          Pick start &amp; end times so worship and announcements are skipped cleanly.
        </div>
        <div className="rounded-2xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-4">
          <p className="font-semibold text-[#1C1917] dark:text-[#F5F0E8] mb-1">
            Linked Scripture
          </p>
          Every Bible verse cited becomes a tap-to-read link with Back-to-Note return.
        </div>
        <div className="rounded-2xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-4">
          <p className="font-semibold text-[#1C1917] dark:text-[#F5F0E8] mb-1">
            Weekly Takeaways
          </p>
          Distills practical reflection questions and checkable steps.
        </div>
      </div>
    </div>
  );
}
