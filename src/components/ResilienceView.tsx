"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  HandHeart,
  Heart,
  RotateCcw,
  Share2,
  Target,
} from "lucide-react";
import { toLocalIsoDate } from "@/lib/advent-data";
import { RESILIENCE_PLAN } from "@/lib/plans/registry";
import { PlanProgress, PlanProgressOp } from "@/lib/plans/types";
import { usePlanProgress } from "@/lib/plans/usePlanProgress";
import { useLocalClock } from "@/lib/useLocalClock";
import {
  PlanJournalCard,
  useJournalDraft,
} from "@/components/plans/PlanJournalCard";
import {
  RESILIENCE_DAYS,
  RESILIENCE_LENGTH,
  RESILIENCE_START_FIELD,
  RESILIENCE_TASKS,
  ResilienceTask,
  resilienceChallengeField,
  resilienceDayId,
  resiliencePlanDayRaw,
  resiliencePrayField,
  resilienceTaskMarker,
  resilienceThanksField,
} from "@/lib/resilience-data";

const INSTANCE = "main";
const TEXT_SAVE_DELAY_MS = 800;

interface ResilienceViewProps {
  initialSelectedDayId?: string | null;
  onConsumedInitialDay?: () => void;
  onOpenScripture: (reference: string, fromDay?: { dayId: string; title: string }) => void;
  onBackToPlans?: () => void;
}

// ---- Pure helpers over saved progress ----

function taskDone(p: PlanProgress, day: number, task: ResilienceTask) {
  return p.markers.includes(resilienceTaskMarker(day, task));
}

function tasksDoneCount(p: PlanProgress, day: number) {
  return RESILIENCE_TASKS.filter((t) => taskDone(p, day, t)).length;
}

function isDayComplete(p: PlanProgress, day: number) {
  return tasksDoneCount(p, day) === RESILIENCE_TASKS.length;
}

function selectedChallenge(p: PlanProgress, day: number) {
  const pick = Number(p.fields[resilienceChallengeField(day)]);
  return RESILIENCE_DAYS[(Number.isInteger(pick) ? pick : day) - 1] ?? RESILIENCE_DAYS[day - 1];
}

/** Ops that set one task, keeping the day's "complete" flag in step with its four tasks. */
function taskOps(p: PlanProgress, day: number, task: ResilienceTask, on: boolean): PlanProgressOp[] {
  if (taskDone(p, day, task) === on) return [];
  const ops: PlanProgressOp[] = [{ op: "setMarker", markerId: resilienceTaskMarker(day, task), on }];
  const others = RESILIENCE_TASKS.filter((t) => t !== task).every((t) => taskDone(p, day, t));
  const completeAfter = on && others;
  if (completeAfter !== p.completedDays.includes(resilienceDayId(day))) {
    ops.push({ op: "setDayComplete", dayId: resilienceDayId(day), completed: completeAfter });
  }
  return ops;
}

/**
 * A text box (who you prayed for, what you're thankful for) that saves a short
 * moment after typing stops, and checks its task off while it has text, the
 * same way the original Resilience Reset app did.
 */
function useSavedText(
  progress: PlanProgress,
  day: number,
  fieldKey: string,
  task: ResilienceTask,
  apply: (ops: PlanProgressOp[]) => Promise<boolean>
) {
  const saved = progress.fields[fieldKey] ?? "";
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const pending = useRef<{ key: string; day: number; text: string } | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    const current = progressRef.current;
    void apply([
      { op: "setField", key: p.key, value: p.text.trim() },
      ...taskOps(current, p.day, task, p.text.trim().length > 0),
    ]).then(() => setDraft((d) => (d !== null && d === p.text ? null : d)));
  }, [apply, task]);

  // Save what was typed before moving to another day or leaving the plan.
  useEffect(() => {
    setDraft(null);
    return () => flush();
  }, [fieldKey, flush]);

  const onChange = (text: string) => {
    setDraft(text);
    pending.current = { key: fieldKey, day, text };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, TEXT_SAVE_DELAY_MS);
  };

  return { value: draft ?? saved, onChange, onBlur: flush };
}

export default function ResilienceView({
  initialSelectedDayId,
  onConsumedInitialDay,
  onOpenScripture,
  onBackToPlans,
}: ResilienceViewProps) {
  const now = useLocalClock();
  const {
    progress,
    status,
    loadError,
    saveError,
    apply,
    retrySave,
    reload,
  } = usePlanProgress(RESILIENCE_PLAN.id, INSTANCE);
  const ready = status === "ready";

  const start = progress.fields[RESILIENCE_START_FIELD];
  const planDayRaw = now ? resiliencePlanDayRaw(start, now) : null;
  const planDay = planDayRaw === null ? null : Math.min(RESILIENCE_LENGTH, planDayRaw);

  const [selectedDay, setSelectedDay] = useState(1);
  const placedRef = useRef(false);
  const lastPlanDayRef = useRef<number | null>(null);

  // Open on the day the reader came back to, otherwise on today's plan day.
  useEffect(() => {
    if (!ready || !now) return;
    const fromReturn = initialSelectedDayId
      ? RESILIENCE_DAYS.find((d) => resilienceDayId(d.day) === initialSelectedDayId)
      : undefined;
    if (fromReturn) {
      setSelectedDay(fromReturn.day);
      placedRef.current = true;
      onConsumedInitialDay?.();
    } else if (!placedRef.current) {
      setSelectedDay(planDay ?? 1);
      placedRef.current = true;
    } else if (planDay !== null && lastPlanDayRef.current !== null && planDay !== lastPlanDayRef.current) {
      // Left open overnight: follow along if the reader was on "today".
      setSelectedDay((d) => (d === lastPlanDayRef.current ? planDay : d));
    }
    lastPlanDayRef.current = planDay;
  }, [ready, now, planDay, initialSelectedDayId, onConsumedInitialDay]);

  const ribbonRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pill = ribbonRef.current?.querySelector<HTMLElement>(`[data-day="${selectedDay}"]`);
    pill?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [selectedDay]);

  const meta = RESILIENCE_DAYS[selectedDay - 1];
  const dayId = resilienceDayId(selectedDay);
  const doneCount = tasksDoneCount(progress, selectedDay);
  const allDone = doneCount === RESILIENCE_TASKS.length;
  const challenge = selectedChallenge(progress, selectedDay);

  const totals = useMemo(() => {
    let complete = 0;
    let longest = 0;
    let run = 0;
    for (const d of RESILIENCE_DAYS) {
      if (isDayComplete(progress, d.day)) {
        complete++;
        run++;
        longest = Math.max(longest, run);
      } else run = 0;
    }
    // Streak counts back from today; today doesn't break it until it's over.
    let streak = 0;
    if (planDayRaw !== null) {
      let d = Math.min(planDayRaw, RESILIENCE_LENGTH);
      if (planDayRaw <= RESILIENCE_LENGTH && !isDayComplete(progress, d)) d--;
      while (d >= 1 && isDayComplete(progress, d)) {
        streak++;
        d--;
      }
    }
    return { complete, longest, streak };
  }, [progress, planDayRaw]);

  const isMissed = (day: number) =>
    planDayRaw !== null && day < planDayRaw && !isDayComplete(progress, day);
  const anyMissed = RESILIENCE_DAYS.some((d) => isMissed(d.day));
  const finished =
    (planDayRaw !== null && planDayRaw > RESILIENCE_LENGTH) ||
    totals.complete === RESILIENCE_LENGTH;

  const pray = useSavedText(progress, selectedDay, resiliencePrayField(selectedDay), "pray", apply);
  const thanks = useSavedText(progress, selectedDay, resilienceThanksField(selectedDay), "thanks", apply);

  // Journal (same card and draft rules as Advent)
  const savedReflection = progress.reflections[dayId] ?? "";
  const journal = useJournalDraft(dayId, savedReflection);
  const [journalSaving, setJournalSaving] = useState(false);
  const [journalSaved, setJournalSaved] = useState(false);
  const [journalError, setJournalError] = useState<string | null>(null);
  useEffect(() => {
    setJournalSaved(false);
    setJournalError(null);
  }, [dayId]);
  const saveJournal = async () => {
    const text = journal.draft;
    setJournalSaving(true);
    setJournalError(null);
    const ok = await apply([{ op: "setReflection", dayId, text }]);
    setJournalSaving(false);
    if (ok) {
      journal.markSaved(text);
      setJournalSaved(true);
    } else {
      setJournalError(ready ? "Check your connection and try again." : "Your progress hasn't loaded yet.");
    }
  };

  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const toggleTask = (task: ResilienceTask, on: boolean) => {
    void apply(taskOps(progress, selectedDay, task, on));
  };

  const pickChallenge = (pick: number) => {
    if (challenge.day === pick) return;
    // Picking a different challenge clears its checkmark, as in the original app.
    void apply([
      { op: "setField", key: resilienceChallengeField(selectedDay), value: pick === selectedDay ? "" : String(pick) },
      ...taskOps(progress, selectedDay, "challenge", false),
    ]);
  };

  const startPlan = async () => {
    if (!now || start) return;
    const ok = await apply([{ op: "setField", key: RESILIENCE_START_FIELD, value: toLocalIsoDate(now) }]);
    setSelectedDay(1);
    if (!ok) setNotice("Your start date hasn't saved yet.");
  };

  const restartPlan = async () => {
    const ok = window.confirm(
      "Restart from Day 1?\n\nThis clears every checkmark, name, and journal entry in this plan. It cannot be undone."
    );
    if (!ok) return;
    await apply([{ op: "resetAll" }]);
    setSelectedDay(1);
    setNotice("Plan cleared. Press Start Day 1 when you're ready.");
  };

  const sharePlan = async () => {
    const url = window.location.origin;
    const text = `I'm doing the Resilience Reset on Lamp: 31 days of a Psalm, a Proverb, prayer, and a daily challenge. Want to do it with me? ${url}`;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Invite copied. Paste it into a text or email.");
    } catch {
      setNotice("Could not copy the invite on this device.");
    }
  };

  const openReading = (ref: string) =>
    onOpenScripture(ref, { dayId, title: `Day ${selectedDay}` });

  const planStatus =
    planDayRaw !== null && planDayRaw > RESILIENCE_LENGTH
      ? `Your ${RESILIENCE_LENGTH}-day plan is finished.`
      : planDay !== null
        ? `Your plan is on Day ${planDay} of ${RESILIENCE_LENGTH}.`
        : "Start today to keep track of which day you're on.";

  const card =
    "rounded-2xl p-4 bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2C2620]";
  const tag =
    "text-[11px] font-semibold uppercase tracking-wider text-[#9A6B24] dark:text-[#DFB164]";
  const checkbox =
    "mt-0.5 h-5 w-5 shrink-0 rounded-md accent-[#9A6B24] disabled:opacity-60";
  const textInput =
    "mt-3 w-full rounded-xl border border-[#DFD5C5] dark:border-[#322C26] bg-[#FAF7F2] dark:bg-[#161310] px-3 py-2 text-base sm:text-sm text-[#1C1917] dark:text-[#F5F0E8] focus:outline-none focus:ring-2 focus:ring-[#B88435]/40 disabled:opacity-60";
  const softBtn =
    "px-3 py-1.5 rounded-xl bg-[#EFE7D8] hover:bg-[#E5D9C3] dark:bg-[#2A241E] dark:hover:bg-[#352E26] text-[#5F4114] dark:text-[#E6C78B] text-xs font-semibold transition disabled:opacity-60";

  return (
    <div className="max-w-3xl mx-auto pb-16 space-y-4">
      {onBackToPlans && (
        <button
          type="button"
          onClick={onBackToPlans}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#7B531A] dark:text-[#DFB164] hover:underline"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>All reading plans</span>
        </button>
      )}

      {(status === "loading" || status === "error" || saveError) && (
        <div
          role={status === "error" || saveError ? "alert" : "status"}
          className={`rounded-2xl px-4 py-2.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 border ${
            status === "error" || saveError
              ? "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
              : "bg-[#FAF4E8] dark:bg-[#241D14] border-[#E6DCCB] dark:border-[#3D3122] text-[#6B635B] dark:text-[#C8BEB2]"
          }`}
        >
          <span>
            {status === "error"
              ? `Your Resilience Reset progress didn't load, so changes are paused to keep what you saved safe. ${loadError ?? ""}`
              : saveError
                ? `Your last change hasn't saved yet. ${saveError}`
                : "Loading your progress…"}
          </span>
          {(status === "error" || saveError) && (
            <button
              type="button"
              onClick={() => (status === "error" ? void reload() : retrySave())}
              className="px-3 py-1 rounded-full bg-white/80 dark:bg-black/30 border border-current text-xs font-semibold"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {/* Header */}
      <header className="space-y-1">
        <p className={tag}>Reading Plan</p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] dark:text-[#FAF7F2]">
            Resilience Reset
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-[#EFE7D8] dark:bg-[#2A241E] text-[#5F4114] dark:text-[#E6C78B] text-xs font-semibold">
            {totals.complete} of {RESILIENCE_LENGTH} days complete
          </span>
          {totals.streak >= 2 && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
              {totals.streak}-day streak
            </span>
          )}
        </div>
        <p className="text-sm text-[#6B635B] dark:text-[#B5ABA0]">
          A Psalm and a Proverb each day, plus prayer, thanks, and a challenge.
        </p>
      </header>

      {/* Start / today / restart, and the day picker */}
      <section className={`${card} space-y-3`} aria-label="Choose a day">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-[#3F3832] dark:text-[#D6CCC0]" aria-live="polite">
            {planStatus}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {!start && (
              <button
                type="button"
                onClick={startPlan}
                disabled={!ready}
                className="px-4 py-2 rounded-xl bg-[#1C1917] text-[#FAF7F2] dark:bg-[#DFB164] dark:text-[#141210] text-sm font-semibold disabled:opacity-60"
              >
                Start Day 1
              </button>
            )}
            {planDay !== null && planDayRaw !== null && planDayRaw <= RESILIENCE_LENGTH && planDay !== selectedDay && (
              <button type="button" onClick={() => setSelectedDay(planDay)} className={softBtn}>
                Go to today
              </button>
            )}
            {start && (
              <button
                type="button"
                onClick={restartPlan}
                disabled={!ready}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#7B531A] dark:text-[#DFB164] hover:underline disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart plan
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
            disabled={selectedDay <= 1}
            aria-label="Previous day"
            className="p-1.5 rounded-lg text-[#6B635B] dark:text-[#B5ABA0] hover:bg-[#EFE7D8] dark:hover:bg-[#2A241E] disabled:opacity-30"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div
            ref={ribbonRef}
            role="group"
            aria-label={`Days 1 to ${RESILIENCE_LENGTH}`}
            className="flex-1 flex gap-1.5 overflow-x-auto py-1 [scrollbar-width:none]"
          >
            {RESILIENCE_DAYS.map((d) => {
              const current = d.day === selectedDay;
              const done = isDayComplete(progress, d.day);
              const missed = isMissed(d.day);
              const today = d.day === planDay && planDayRaw !== null && planDayRaw <= RESILIENCE_LENGTH;
              let label = `Day ${d.day}`;
              if (done) label += ", completed";
              if (missed) label += ", not finished";
              if (today) label += ", today";
              return (
                <button
                  key={d.day}
                  type="button"
                  data-day={d.day}
                  aria-label={label}
                  aria-current={current ? "true" : undefined}
                  onClick={() => setSelectedDay(d.day)}
                  className={`relative shrink-0 h-9 w-9 rounded-xl text-xs font-semibold tabular-nums border transition ${
                    current
                      ? "bg-[#1C1917] text-[#FAF7F2] border-[#1C1917] dark:bg-[#DFB164] dark:text-[#141210] dark:border-[#DFB164]"
                      : done
                        ? "bg-[#9A6B24]/15 text-[#5F4114] border-[#9A6B24]/40 dark:bg-[#DFB164]/15 dark:text-[#E6C78B] dark:border-[#DFB164]/40"
                        : missed
                          ? "bg-transparent text-[#9C8F80] border-dashed border-[#C9B9A2] dark:border-[#4A4037]"
                          : "bg-transparent text-[#574F47] dark:text-[#BDB4AA] border-[#E6DCCB] dark:border-[#2C2620]"
                  } ${today && !current ? "ring-2 ring-[#B88435]/50" : ""}`}
                >
                  {String(d.day).padStart(2, "0")}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setSelectedDay((d) => Math.min(RESILIENCE_LENGTH, d + 1))}
            disabled={selectedDay >= RESILIENCE_LENGTH}
            aria-label="Next day"
            className="p-1.5 rounded-lg text-[#6B635B] dark:text-[#B5ABA0] hover:bg-[#EFE7D8] dark:hover:bg-[#2A241E] disabled:opacity-30"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-[#786F66] dark:text-[#9C9288]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#9A6B24]/40 dark:bg-[#DFB164]/40" /> Completed day
          </span>
          {anyMissed && (
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-[#9C8F80]" /> Not finished
            </span>
          )}
        </div>
      </section>

      {finished && (
        <section className={`${card} border-[#B88435]/50 bg-[#FAF4E8] dark:bg-[#241D14] space-y-2`}>
          <h2 className="font-serif text-lg font-semibold text-[#1C1917] dark:text-[#FAF7F2]">
            You finished the Resilience Reset
          </h2>
          <p className="text-sm text-[#574F47] dark:text-[#C8BEB2]">
            You completed {totals.complete} of {RESILIENCE_LENGTH} days
            {totals.longest > 1 ? `, with a longest streak of ${totals.longest} days in a row. ` : ". "}
            Your entries are still here to look back on. Keep going with a friend, or start the 31 days again.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={sharePlan} className={softBtn}>
              Invite a friend to start
            </button>
            <button type="button" onClick={restartPlan} className="text-xs font-semibold text-[#7B531A] dark:text-[#DFB164] hover:underline">
              Start over from Day 1
            </button>
          </div>
        </section>
      )}

      {/* Day banner */}
      <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
        <div>
          <h2 className="font-serif text-3xl font-semibold text-[#1C1917] dark:text-[#FAF7F2]">
            Day {selectedDay}
          </h2>
          <p className="text-sm text-[#6B635B] dark:text-[#B5ABA0]">
            Psalm {meta.psalm} · Proverbs {meta.proverb}
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold ${
            allDone
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "bg-[#EFE7D8] text-[#5F4114] dark:bg-[#2A241E] dark:text-[#E6C78B]"
          }`}
        >
          {doneCount} of 4 complete{allDone ? " ✓" : ""}
        </span>
      </div>

      {/* 1. Scripture */}
      <section className={card}>
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            className={checkbox}
            checked={taskDone(progress, selectedDay, "read")}
            disabled={!ready}
            onChange={(e) => toggleTask("read", e.target.checked)}
          />
          <span>
            <span className={`${tag} flex items-center gap-1.5`}>
              <BookOpen className="w-3.5 h-3.5" /> Scripture reading
            </span>
            <span className="block font-serif text-lg text-[#1C1917] dark:text-[#FAF7F2]">
              Read Psalm {meta.psalm} and Proverbs {meta.proverb}
            </span>
          </span>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => openReading(`Psalms ${meta.psalm}`)} className={softBtn}>
            Read Psalm {meta.psalm}
          </button>
          <button type="button" onClick={() => openReading(`Proverbs ${meta.proverb}`)} className={softBtn}>
            Read Proverbs {meta.proverb}
          </button>
        </div>
      </section>

      {/* 2 & 3. Prayer and thanks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <section className={card}>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className={checkbox}
              checked={taskDone(progress, selectedDay, "pray")}
              disabled={!ready}
              onChange={(e) => toggleTask("pray", e.target.checked)}
            />
            <span>
              <span className={`${tag} flex items-center gap-1.5`}>
                <HandHeart className="w-3.5 h-3.5" /> Prayer
              </span>
              <span className="block font-semibold text-[#1C1917] dark:text-[#FAF7F2]">Pray for someone</span>
            </span>
          </label>
          <input
            type="text"
            maxLength={120}
            className={textInput}
            placeholder="Who are you praying for today?"
            aria-label="Who are you praying for today?"
            value={pray.value}
            disabled={!ready}
            onChange={(e) => pray.onChange(e.target.value)}
            onBlur={pray.onBlur}
          />
        </section>

        <section className={card}>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              className={checkbox}
              checked={taskDone(progress, selectedDay, "thanks")}
              disabled={!ready}
              onChange={(e) => toggleTask("thanks", e.target.checked)}
            />
            <span>
              <span className={`${tag} flex items-center gap-1.5`}>
                <Heart className="w-3.5 h-3.5" /> Gratitude
              </span>
              <span className="block font-semibold text-[#1C1917] dark:text-[#FAF7F2]">
                Name something you&apos;re thankful for
              </span>
            </span>
          </label>
          <input
            type="text"
            maxLength={120}
            className={textInput}
            placeholder="What are you thankful for today?"
            aria-label="What are you thankful for today?"
            value={thanks.value}
            disabled={!ready}
            onChange={(e) => thanks.onChange(e.target.value)}
            onBlur={thanks.onBlur}
          />
        </section>
      </div>

      {/* 4. Daily challenge */}
      <section className={`${card} space-y-3`} aria-labelledby="rr-challenge-heading">
        <h3 id="rr-challenge-heading" className={`${tag} flex items-center gap-1.5`}>
          <Target className="w-3.5 h-3.5" /> Daily challenge
        </h3>
        <div>
          <label htmlFor="rr-challenge-select" className="block text-xs text-[#6B635B] dark:text-[#B5ABA0] mb-1">
            Choose from 31 challenges
          </label>
          <select
            id="rr-challenge-select"
            value={challenge.day}
            disabled={!ready}
            onChange={(e) => pickChallenge(Number(e.target.value))}
            className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#322C26] bg-[#FAF7F2] dark:bg-[#161310] px-3 py-2 text-base sm:text-sm text-[#1C1917] dark:text-[#F5F0E8] disabled:opacity-60"
          >
            {RESILIENCE_DAYS.map((d) => (
              <option key={d.day} value={d.day}>
                {String(d.day).padStart(2, "0")}. {d.title}
              </option>
            ))}
          </select>
        </div>
        <p className="font-serif text-lg text-[#1C1917] dark:text-[#FAF7F2]" aria-live="polite" id="rr-challenge-text">
          {challenge.challenge}
        </p>
        {challenge.note && (
          <p className="text-xs text-[#6B635B] dark:text-[#B5ABA0] flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{challenge.note}</span>
          </p>
        )}
        {challenge.sharePage && (
          <button type="button" onClick={sharePlan} className={`${softBtn} inline-flex items-center gap-1.5`}>
            <Share2 className="w-3.5 h-3.5" /> Send Lamp to a friend
          </button>
        )}
        <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-[#1C1917] dark:text-[#FAF7F2]">
          <input
            type="checkbox"
            className={checkbox}
            aria-describedby="rr-challenge-text"
            checked={taskDone(progress, selectedDay, "challenge")}
            disabled={!ready}
            onChange={(e) => toggleTask("challenge", e.target.checked)}
          />
          Mark complete
        </label>
      </section>

      {/* 5. Journal */}
      <PlanJournalCard
        textareaId="rr-journal"
        draft={journal.draft}
        dirty={journal.dirty}
        onDraftChange={(t) => {
          journal.setDraft(t);
          setJournalSaved(false);
        }}
        onSave={saveJournal}
        saving={journalSaving}
        justSaved={journalSaved}
        error={journalError}
        disabled={!ready}
        placeholder="Write your reflections on today's Psalm, Proverb, and daily challenge..."
      />

      {notice && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#1C1917] text-[#FAF7F2] dark:bg-[#DFB164] dark:text-[#141210] text-sm font-semibold shadow-lg inline-flex items-center gap-1.5"
        >
          <Check className="w-4 h-4" /> {notice}
        </div>
      )}
    </div>
  );
}
