"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Loader2,
  Compass,
  GraduationCap,
  HeartHandshake,
  AlertCircle,
} from "lucide-react";
import { AppSettings, StudyNote } from "@/lib/types";
import { aiHeaders } from "@/lib/client-api";

interface GuidedStudyViewProps {
  settings: AppSettings;
  onNoteCreated: (note: StudyNote) => void;
}

export default function GuidedStudyView({
  settings,
  onNoteCreated,
}: GuidedStudyViewProps) {
  const [guidedMode, setGuidedMode] = useState<
    "passage" | "lesson" | "struggle"
  >("passage");
  const [guidedTopic, setGuidedTopic] = useState("");
  const [guidedAudience, setGuidedAudience] = useState("");
  const [guidedDetails, setGuidedDetails] = useState("");
  const [generatingStudy, setGeneratingStudy] = useState(false);
  const [guidedError, setGuidedError] = useState<string | null>(null);

  const handleGenerateGuided = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guidedTopic.trim()) return;
    setGeneratingStudy(true);
    setGuidedError(null);
    try {
      const res = await fetch("/api/ai/guided-study", {
        method: "POST",
        headers: aiHeaders(settings),
        body: JSON.stringify({
          mode: guidedMode,
          topic: guidedTopic.trim(),
          audience: guidedAudience.trim() || undefined,
          details: guidedDetails.trim() || undefined,
          saveToLibrary: true,
        }),
      });
      const data = (await res.json()) as { note?: StudyNote; error?: string };
      if (!res.ok || !data.note) {
        throw new Error(data.error || "Failed to generate guided study.");
      }
      onNoteCreated(data.note);
    } catch (err) {
      setGuidedError(
        err instanceof Error ? err.message : "Could not build study."
      );
    } finally {
      setGeneratingStudy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto pb-16 space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight">
          Guided Study
        </h1>
        <p className="mt-2 text-sm text-[#6B635B] dark:text-[#A39A90]">
          Pick a path, name a passage or a need, and Lamp writes a full study
          and saves it to your Library.
        </p>
      </div>

      {guidedError && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{guidedError}</span>
        </div>
      )}

      <form
        onSubmit={handleGenerateGuided}
        className="rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            {
              id: "passage" as const,
              title: "Study a Passage",
              desc: "Deep verse-by-verse breakdown, history & Greek/Hebrew insights",
              icon: Compass,
            },
            {
              id: "lesson" as const,
              title: "Create a Lesson / Sermon",
              desc: "Teaching outline, illustrations & small-group questions",
              icon: GraduationCap,
            },
            {
              id: "struggle" as const,
              title: "Struggling With Something",
              desc: "Compassionate Scripture guidance & prayer for real life",
              icon: HeartHandshake,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = guidedMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setGuidedMode(item.id)}
                className={`text-left p-4 rounded-2xl border transition ${
                  active
                    ? "border-[#9A6B24] bg-[#F7EAD0]/55 dark:bg-[#33281A]"
                    : "border-[#E6DCCB] dark:border-[#2F2A24] hover:border-[#B88435]"
                }`}
              >
                <Icon
                  className={`w-5 h-5 mb-2 ${
                    active
                      ? "text-[#9A6B24] dark:text-[#DFB164]"
                      : "text-[#6B635B]"
                  }`}
                />
                <p className="font-serif text-base font-semibold">
                  {item.title}
                </p>
                <p className="text-xs text-[#6B635B] dark:text-[#A39A90] mt-1 leading-relaxed">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1.5">
              {guidedMode === "passage"
                ? "Bible Passage (e.g. John 1:1-14, Psalm 23, Romans 8)"
                : guidedMode === "lesson"
                ? "Sermon or Lesson Topic / Passage"
                : "What are you walking through right now?"}
            </label>
            <input
              type="text"
              required
              value={guidedTopic}
              onChange={(e) => setGuidedTopic(e.target.value)}
              placeholder={
                guidedMode === "passage"
                  ? "e.g. John 1:1-14"
                  : guidedMode === "lesson"
                  ? "e.g. Forgiveness in Matthew 18"
                  : "e.g. Anxiety about the future, forgiving someone who hurt me..."
              }
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/50"
            />
          </div>

          {guidedMode === "lesson" && (
            <div>
              <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1.5">
                Audience (optional — e.g., Youth group, Men&apos;s study, Sunday morning)
              </label>
              <input
                type="text"
                value={guidedAudience}
                onChange={(e) => setGuidedAudience(e.target.value)}
                placeholder="e.g. Small group of 10 adults (45 minutes)"
                className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1.5">
              Extra context or questions you want answered (optional)
            </label>
            <textarea
              rows={3}
              value={guidedDetails}
              onChange={(e) => setGuidedDetails(e.target.value)}
              placeholder="Share any specific questions, life details, or focus areas..."
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-[#FAF7F2] dark:bg-[#141210] p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={generatingStudy || !guidedTopic.trim()}
          className="w-full py-3.5 rounded-2xl bg-[#9A6B24] hover:bg-[#7B531A] text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-45"
        >
          {generatingStudy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Building Your Guided Study...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Study & Save to Library
            </>
          )}
        </button>
      </form>
    </div>
  );
}
