"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import {
  Flame,
  Sparkles,
  BookOpen,
  Volume2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Star,
  Bookmark,
  X,
  ArrowRight,
  PenLine,
} from "lucide-react";
import {
  AdventCandleId,
  AdventProgress,
  AppSettings,
  StudyNote,
} from "@/lib/types";
import {
  ADVENT_CANDLES,
  AdventCandleMeta,
  ScheduledAdventDay,
  buildAdventSchedule,
  resolveActiveAdventYear,
} from "@/lib/advent-data";
import { pronounceWord } from "@/lib/pronounce";

interface AdventViewProps {
  settings: AppSettings;
  initialSelectedDayId?: string | null;
  onConsumedInitialDay?: () => void;
  onOpenScripture: (
    reference: string,
    fromAdvent?: { dayId: string; title: string }
  ) => void;
  onSaveStudyNote: (note: Partial<StudyNote>) => Promise<StudyNote | null>;
}

const WREATH_CANDLE_SLOTS: Record<
  AdventCandleId,
  { cx: number; baseY: number; width: number; height: number; shortTag: string }
> = {
  hope: { cx: 92, baseY: 188, width: 26, height: 74, shortTag: "1 · Hope" },
  peace: { cx: 328, baseY: 188, width: 26, height: 74, shortTag: "2 · Peace" },
  christ: {
    cx: 210,
    baseY: 199,
    width: 34,
    height: 96,
    shortTag: "★ Christ",
  },
  joy: { cx: 144, baseY: 216, width: 26, height: 70, shortTag: "3 · Joy" },
  love: { cx: 276, baseY: 216, width: 26, height: 70, shortTag: "4 · Love" },
};

// Back-to-front painter's order for natural 3D depth on the evergreen wreath
const WREATH_PAINT_ORDER: AdventCandleId[] = [
  "hope",
  "peace",
  "christ",
  "joy",
  "love",
];

const PATH_VIEW_WIDTH = 380;
const WEEKDAY_CURVE_X = [190, 266, 288, 216, 118, 92, 152];

interface PathNodeLayout {
  day: ScheduledAdventDay;
  x: number;
  y: number;
  gateAbove?: {
    candle: AdventCandleMeta;
    y: number;
  };
}

export default function AdventView({
  initialSelectedDayId,
  onConsumedInitialDay,
  onOpenScripture,
  onSaveStudyNote,
}: AdventViewProps) {
  // Deterministic UTC noon initial date for SSR, upgraded to local browser clock on mount
  const [clientNow, setClientNow] = useState<Date>(() => {
    const d = new Date();
    return new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0)
    );
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setClientNow(new Date());
    setMounted(true);
  }, []);

  const activeYear = useMemo(
    () => resolveActiveAdventYear(clientNow),
    [clientNow]
  );

  const schedule = useMemo(
    () => buildAdventSchedule(activeYear, clientNow),
    [activeYear, clientNow]
  );

  const candleById = useMemo(() => {
    const map = new Map<AdventCandleId, AdventCandleMeta>();
    for (const c of ADVENT_CANDLES) map.set(c.id, c);
    return map;
  }, []);

  const [progress, setProgress] = useState<AdventProgress>({
    year: activeYear,
    litCandles: [],
    completedDays: [],
    reflections: {},
    updatedAt: "",
  });
  const [loadingProgress, setLoadingProgress] = useState(true);

  const [selectedDayId, setSelectedDayId] = useState<string>("w1-d1");
  const [focusedCandleId, setFocusedCandleId] =
    useState<AdventCandleId>("hope");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [speakingWord, setSpeakingWord] = useState(false);

  // Reflection note draft for the currently selected day
  const [reflectionDraft, setReflectionDraft] = useState("");
  const [savingReflection, setSavingReflection] = useState(false);
  const [reflectionSavedAt, setReflectionSavedAt] = useState(false);
  const [savingLibraryNote, setSavingLibraryNote] = useState(false);
  const [savedToLibrary, setSavedToLibrary] = useState(false);

  const stepRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const devotionalCardRef = useRef<HTMLDivElement | null>(null);
  const didAutoSelectRef = useRef(false);

  // Load synced per-user Advent progress from Cloudflare KV
  useEffect(() => {
    let cancelled = false;
    setLoadingProgress(true);
    fetch(`/api/advent?year=${activeYear}`)
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { progress?: AdventProgress };
        return data.progress || null;
      })
      .then((loaded) => {
        if (cancelled || !loaded) return;
        setProgress(loaded);
      })
      .catch(() => {
        // Keep optimistic local state if offline
      })
      .finally(() => {
        if (!cancelled) setLoadingProgress(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeYear]);

  // Honor explicit return day (e.g., returning from Bible Reader)
  useEffect(() => {
    if (initialSelectedDayId) {
      const found = schedule.find((d) => d.id === initialSelectedDayId);
      if (found) {
        setSelectedDayId(found.id);
        setFocusedCandleId(found.candleId);
        didAutoSelectRef.current = true;
      }
      onConsumedInitialDay?.();
    }
  }, [initialSelectedDayId, schedule, onConsumedInitialDay]);

  // Default to Today's step (or next uncompleted step) once mounted & loaded
  useEffect(() => {
    if (!mounted || loadingProgress || didAutoSelectRef.current) return;
    didAutoSelectRef.current = true;

    const todayStep = schedule.find((d) => d.isToday);
    if (todayStep) {
      setSelectedDayId(todayStep.id);
      setFocusedCandleId(todayStep.candleId);
      return;
    }

    const completedSet = new Set(progress.completedDays);
    const nextUncompleted = schedule.find((d) => !completedSet.has(d.id));
    const chosen = nextUncompleted || schedule[0];
    if (chosen) {
      setSelectedDayId(chosen.id);
      setFocusedCandleId(chosen.candleId);
    }
  }, [mounted, loadingProgress, schedule, progress.completedDays]);

  const selectedDay = useMemo(
    () => schedule.find((d) => d.id === selectedDayId) || schedule[0],
    [schedule, selectedDayId]
  );

  const selectedIndex = useMemo(
    () => schedule.findIndex((d) => d.id === selectedDay?.id),
    [schedule, selectedDay]
  );

  // Sync reflection draft when switching days or receiving KV progress
  useEffect(() => {
    if (!selectedDay) return;
    setReflectionDraft(progress.reflections[selectedDay.id] || "");
    setReflectionSavedAt(false);
    setSavedToLibrary(false);
  }, [selectedDay?.id, progress.reflections]);

  const persistProgress = useCallback(
    async (payload: {
      litCandles?: AdventCandleId[];
      completedDays?: string[];
      reflectionUpdate?: { dayId: string; text: string };
    }) => {
      try {
        const res = await fetch("/api/advent", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            year: activeYear,
            ...payload,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { progress?: AdventProgress };
          if (data.progress) {
            setProgress(data.progress);
          }
        }
      } catch {
        // Optimistic UI already updated
      }
    },
    [activeYear]
  );

  const litSet = useMemo(
    () => new Set<AdventCandleId>(progress.litCandles),
    [progress.litCandles]
  );

  const completedSet = useMemo(
    () => new Set<string>(progress.completedDays),
    [progress.completedDays]
  );

  const handleToggleCandle = (candleId: AdventCandleId, forceLit?: boolean) => {
    setFocusedCandleId(candleId);
    const currentlyLit = litSet.has(candleId);
    const shouldLight = forceLit !== undefined ? forceLit : !currentlyLit;
    if (shouldLight === currentlyLit) return;

    const nextCandles = shouldLight
      ? Array.from(new Set([...progress.litCandles, candleId]))
      : progress.litCandles.filter((c) => c !== candleId);

    setProgress((prev) => ({ ...prev, litCandles: nextCandles }));
    persistProgress({ litCandles: nextCandles });
  };

  const handleWreathCandleClick = (candleId: AdventCandleId) => {
    const isLit = litSet.has(candleId);
    if (!isLit) {
      // Tactile 1-tap candle lighting!
      handleToggleCandle(candleId, true);
    } else if (focusedCandleId === candleId) {
      // Tapping an already-focused lit candle toggles it off
      handleToggleCandle(candleId, false);
    } else {
      // First tap on an already-lit candle focuses its liturgy & prayer
      setFocusedCandleId(candleId);
    }
  };

  const handleToggleDayComplete = (day: ScheduledAdventDay) => {
    const isDone = completedSet.has(day.id);
    const nextCompleted = isDone
      ? progress.completedDays.filter((id) => id !== day.id)
      : Array.from(new Set([...progress.completedDays, day.id]));

    // When completing a Sunday / Christmas candle-lighting day, also light its wreath candle!
    let nextCandles = progress.litCandles;
    if (!isDone && day.isCandleLightingDay && !litSet.has(day.candleId)) {
      nextCandles = Array.from(new Set([...progress.litCandles, day.candleId]));
      setFocusedCandleId(day.candleId);
    }

    setProgress((prev) => ({
      ...prev,
      completedDays: nextCompleted,
      litCandles: nextCandles,
    }));

    persistProgress({
      completedDays: nextCompleted,
      litCandles: nextCandles,
    });
  };

  const handleSaveReflection = async () => {
    if (!selectedDay) return;
    setSavingReflection(true);
    const trimmed = reflectionDraft.trim();
    setProgress((prev) => {
      const nextReflections = { ...prev.reflections };
      if (trimmed) nextReflections[selectedDay.id] = trimmed;
      else delete nextReflections[selectedDay.id];
      return { ...prev, reflections: nextReflections };
    });
    try {
      await persistProgress({
        reflectionUpdate: { dayId: selectedDay.id, text: trimmed },
      });
      setReflectionSavedAt(true);
    } finally {
      setSavingReflection(false);
    }
  };

  const handleSaveDayToLibrary = async () => {
    if (!selectedDay) return;
    const candle = candleById.get(selectedDay.candleId);
    setSavingLibraryNote(true);
    try {
      const personal = reflectionDraft.trim();
      if (personal !== (progress.reflections[selectedDay.id] || "")) {
        await persistProgress({
          reflectionUpdate: { dayId: selectedDay.id, text: personal },
        });
      }
      const saved = await onSaveStudyNote({
        title: `Advent Day ${selectedDay.dayNumber}: ${selectedDay.title}`,
        sourceType: "verse",
        series: `Advent ${activeYear}`,
        tags: [
          "Advent",
          candle ? `Candle of ${candle.theme}` : "Advent Path",
          selectedDay.wordGem.strongs,
        ],
        summary: selectedDay.reflection,
        keyThemes: [
          candle ? `${candle.theme} (${candle.traditionalName})` : "Advent",
          `${selectedDay.wordGem.word} (${selectedDay.wordGem.transliteration}) — ${selectedDay.wordGem.gloss}`,
        ],
        outline: [
          {
            heading: `${selectedDay.wordGem.language} Word Gem · ${selectedDay.wordGem.strongs}`,
            points: [
              `${selectedDay.wordGem.word} (${selectedDay.wordGem.transliteration}): ${selectedDay.wordGem.gloss}`,
              selectedDay.wordGem.insight,
            ],
          },
          {
            heading: "Candlelight Prayer",
            points: [selectedDay.prayer],
          },
        ],
        scriptureReferences: [
          {
            reference: selectedDay.scriptureRef,
            context: `"${selectedDay.keyVerseText}"`,
          },
        ],
        actionableTakeaways: [
          {
            id: `advent-walk-${selectedDay.id}-${Date.now()}`,
            text: selectedDay.walkStep,
            completed: completedSet.has(selectedDay.id),
          },
        ],
        reflectionQuestions: [
          "Where is Jesus inviting me to walk in His light today?",
        ],
        personalNotes:
          personal ||
          `"${selectedDay.keyVerseText}" (${selectedDay.scriptureRef})`,
      });
      if (saved) {
        setSavedToLibrary(true);
      }
    } finally {
      setSavingLibraryNote(false);
    }
  };

  const handlePronounceGem = (day: ScheduledAdventDay) => {
    pronounceWord({
      text: day.wordGem.word,
      fallbackText: day.wordGem.transliteration,
      language: day.wordGem.language,
      strongs: day.wordGem.strongs,
      onStart: () => setSpeakingWord(true),
      onEnd: () => setSpeakingWord(false),
    });
  };

  const handleSelectStep = (
    day: ScheduledAdventDay,
    options?: { openSheetOnMobile?: boolean }
  ) => {
    setSelectedDayId(day.id);
    setFocusedCandleId(day.candleId);
    if (
      options?.openSheetOnMobile &&
      typeof window !== "undefined" &&
      window.innerWidth < 1024
    ) {
      setMobileSheetOpen(true);
    }
  };

  const scrollToStep = (dayId: string) => {
    const el = stepRefs.current[dayId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const todayStep = useMemo(
    () => schedule.find((d) => d.isToday) || null,
    [schedule]
  );

  // Build exact Winding S-Curve Stepping-Stone Path layout
  const pathLayout = useMemo(() => {
    const nodes: PathNodeLayout[] = [];
    let currentY = 86;
    let weekStepCounter = 0;

    for (let i = 0; i < schedule.length; i++) {
      const day = schedule[i];
      let gateAbove: PathNodeLayout["gateAbove"] | undefined;

      if (day.isCandleLightingDay) {
        weekStepCounter = 0;
        if (i > 0) {
          currentY += 74;
        }
        const candle = candleById.get(day.candleId);
        if (candle) {
          gateAbove = {
            candle,
            y: currentY - 56,
          };
        }
      }

      let x = WEEKDAY_CURVE_X[weekStepCounter % WEEKDAY_CURVE_X.length];
      if (day.isCandleLightingDay || day.isChristmasDay) {
        x = 190;
      } else if (day.isChristmasEve) {
        x = 134;
      }

      nodes.push({
        day,
        x,
        y: currentY,
        gateAbove,
      });

      weekStepCounter += 1;
      currentY += 110;
    }

    return {
      nodes,
      totalHeight: currentY + 34,
    };
  }, [schedule, candleById]);

  const focusedCandle =
    candleById.get(focusedCandleId) || ADVENT_CANDLES[0];
  const focusedCandleIsLit = litSet.has(focusedCandle.id);
  const litCount = progress.litCandles.length;
  const completedCount = schedule.filter((d) => completedSet.has(d.id)).length;
  const pctComplete =
    schedule.length > 0
      ? Math.round((completedCount / schedule.length) * 100)
      : 0;

  // Reusable Devotional Study Panel content (rendered in sticky right column on Desktop & slide-up sheet + card on Mobile)
  const renderDevotionalBody = (inMobileSheet = false) => {
    if (!selectedDay) return null;
    const dayCandle = candleById.get(selectedDay.candleId) || ADVENT_CANDLES[0];
    const isCompleted = completedSet.has(selectedDay.id);
    const isDayCandleLit = litSet.has(dayCandle.id);
    const prevDay = selectedIndex > 0 ? schedule[selectedIndex - 1] : null;
    const nextDay =
      selectedIndex >= 0 && selectedIndex < schedule.length - 1
        ? schedule[selectedIndex + 1]
        : null;

    return (
      <div className="space-y-4">
        {/* Top Day Navigation & Candle Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              style={{ backgroundColor: dayCandle.badgeColor }}
              className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white shadow-sm"
            >
              {dayCandle.id === "christ"
                ? "Christ Candle"
                : `Week ${dayCandle.weekNumber} · ${dayCandle.theme}`}
            </span>
            <span className="text-xs font-semibold text-[#6B635B] dark:text-[#B5ABA0]">
              Day {selectedDay.dayNumber} of {schedule.length} ·{" "}
              {selectedDay.dateLabel}
            </span>
            {selectedDay.isToday && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[#9A6B24] dark:text-[#F5C26B] text-[10px] font-bold uppercase tracking-wider">
                Today
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!prevDay}
              onClick={() => prevDay && handleSelectStep(prevDay)}
              aria-label="Previous Advent day"
              className="p-1.5 rounded-lg border border-[#E6DCCB] dark:border-[#332C25] text-[#574F47] dark:text-[#C8BEB2] disabled:opacity-35 hover:bg-[#F5EFE4] dark:hover:bg-[#26211C] transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!nextDay}
              onClick={() => nextDay && handleSelectStep(nextDay)}
              aria-label="Next Advent day"
              className="p-1.5 rounded-lg border border-[#E6DCCB] dark:border-[#332C25] text-[#574F47] dark:text-[#C8BEB2] disabled:opacity-35 hover:bg-[#F5EFE4] dark:hover:bg-[#26211C] transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {inMobileSheet && (
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close devotional sheet"
                className="ml-1 p-1.5 rounded-lg bg-[#F2ECE1] dark:bg-[#2A2520] text-[#574F47] dark:text-[#D5CBBF]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Title */}
        <div>
          <h3 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#FAF7F2] leading-snug">
            {selectedDay.title}
          </h3>
        </div>

        {/* Special Candle-Lighting Sunday / Christmas Banner */}
        {selectedDay.isCandleLightingDay && (
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#231A12] via-[#2F2114] to-[#1D150F] border border-[#DFB164]/45 text-[#FAF7F2] shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2CA7E] flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 fill-[#F59E0B] text-[#FDE68A]" />
                  <span>
                    {dayCandle.traditionalName} · Candle Lighting
                  </span>
                </p>
                <p className="text-xs text-[#EDE2CE] mt-1 leading-relaxed">
                  {dayCandle.liturgyCall}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleCandle(dayCandle.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition ${
                  isDayCandleLit
                    ? "bg-[#DFB164] text-[#141210] shadow-sm"
                    : "bg-[#F59E0B] hover:bg-[#D97706] text-[#141210] shadow-md"
                }`}
              >
                <Flame className="w-3.5 h-3.5 fill-current" />
                <span>{isDayCandleLit ? "Lit ✓" : "Light Candle"}</span>
              </button>
            </div>
          </div>
        )}

        {/* Primary Scripture Passage + 1-Tap Open in Bible Reader */}
        <div className="rounded-2xl p-4 bg-gradient-to-br from-[#FBF6EC] to-[#F3E7D0] dark:from-[#231D16] dark:to-[#1B1611] border border-[#E4D1B0] dark:border-[#3D3122]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8C5E1A] dark:text-[#DFB164]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Today&apos;s Scripture · {selectedDay.scriptureRef}</span>
            </span>
          </div>
          <blockquote className="font-serif italic text-sm sm:text-[15px] leading-relaxed text-[#26211C] dark:text-[#F3ECE0] border-l-2 border-[#C8933F] pl-3 my-2">
            &ldquo;{selectedDay.keyVerseText}&rdquo;
          </blockquote>
          <button
            type="button"
            onClick={() => {
              setMobileSheetOpen(false);
              onOpenScripture(selectedDay.scriptureRef, {
                dayId: selectedDay.id,
                title: `Day ${selectedDay.dayNumber}: ${selectedDay.title}`,
              });
            }}
            className="mt-2.5 w-full sm:w-auto px-3.5 py-2 rounded-xl bg-[#9A6B24] hover:bg-[#7E561B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.99] transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Read {selectedDay.scriptureRef} in Bible Reader</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Devotional Reflection */}
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8C7A65] dark:text-[#A89B8C]">
            Devotional Reflection
          </h4>
          <p className="text-sm sm:text-[15px] leading-relaxed text-[#2E2924] dark:text-[#E7DFD3]">
            {selectedDay.reflection}
          </p>
        </div>

        {/* Original Hebrew / Greek Word Gem */}
        <div className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-br from-[#F5F3FF] to-[#EAE6FF] dark:from-[#211D33] dark:to-[#171425] border border-[#D4CEFA] dark:border-[#3A325E]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-700 dark:text-indigo-300">
                  {selectedDay.wordGem.language} Word Gem
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 text-[10px] font-mono font-semibold">
                  {selectedDay.wordGem.strongs}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span className="font-serif text-2xl sm:text-[26px] font-semibold text-[#1C1917] dark:text-[#FAF7F2]">
                  {selectedDay.wordGem.word}
                </span>
                <span className="text-xs sm:text-sm italic text-indigo-900/80 dark:text-indigo-200/90">
                  ({selectedDay.wordGem.transliteration})
                </span>
                <span className="text-xs font-semibold text-[#433C35] dark:text-[#DDD6FE]">
                  — {selectedDay.wordGem.gloss}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handlePronounceGem(selectedDay)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition ${
                speakingWord
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-white/85 dark:bg-black/30 border-indigo-200 dark:border-indigo-400/30 text-indigo-700 dark:text-indigo-200 hover:border-indigo-400"
              }`}
            >
              <Volume2
                className={`w-3.5 h-3.5 ${speakingWord ? "animate-pulse" : ""}`}
              />
              <span>Hear</span>
            </button>
          </div>
          <p className="text-xs sm:text-[13px] leading-relaxed text-[#3F3933] dark:text-[#D3CEEA] mt-2">
            {selectedDay.wordGem.insight}
          </p>
        </div>

        {/* Candlelight Prayer & Today's Walk Step */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl p-3.5 bg-[#FAF7F2] dark:bg-[#161310] border border-[#E6DCCB] dark:border-[#2C2620]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6B24] dark:text-[#DFB164] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              <span>Candlelight Prayer</span>
            </p>
            <p className="font-serif italic text-xs sm:text-[13px] leading-relaxed text-[#3B342E] dark:text-[#DED5C8] mt-1.5">
              &ldquo;{selectedDay.prayer}&rdquo;
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[#FAF7F2] dark:bg-[#161310] border border-[#E6DCCB] dark:border-[#2C2620]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              <span>Today&apos;s Walk Step</span>
            </p>
            <p className="text-xs sm:text-[13px] leading-relaxed text-[#3B342E] dark:text-[#DED5C8] mt-1.5">
              {selectedDay.walkStep}
            </p>
          </div>
        </div>

        {/* Personal Advent Reflection Journal */}
        <div className="rounded-2xl p-3.5 bg-[#FAF7F2] dark:bg-[#161310] border border-[#E6DCCB] dark:border-[#2C2620] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={
                inMobileSheet
                  ? "advent-reflection-mobile"
                  : "advent-reflection-desktop"
              }
              className="text-[11px] font-bold uppercase tracking-wider text-[#6B635B] dark:text-[#B5ABA0] inline-flex items-center gap-1.5"
            >
              <PenLine className="w-3.5 h-3.5 text-[#9A6B24] dark:text-[#DFB164]" />
              <span>My Reflection &amp; Prayer Note</span>
            </label>
            {reflectionSavedAt && (
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <Check className="w-3 h-3" /> Saved
              </span>
            )}
          </div>
          <textarea
            id={
              inMobileSheet
                ? "advent-reflection-mobile"
                : "advent-reflection-desktop"
            }
            rows={2}
            value={reflectionDraft}
            onChange={(e) => {
              setReflectionDraft(e.target.value);
              setReflectionSavedAt(false);
            }}
            placeholder="Jot a short prayer, gratitude, or how God spoke to you today..."
            className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#322C26] bg-[#FDFCFA] dark:bg-[#1D1A17] px-3 py-2 text-base sm:text-xs text-[#1C1917] dark:text-[#F5F0E8] focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSaveReflection}
              disabled={savingReflection}
              className="px-3 py-1.5 rounded-xl bg-[#EFE7D8] hover:bg-[#E5D9C3] dark:bg-[#2A241E] dark:hover:bg-[#352E26] text-[#5F4114] dark:text-[#E6C78B] text-xs font-semibold transition"
            >
              {savingReflection ? "Saving..." : "Save Reflection"}
            </button>

            <button
              type="button"
              onClick={handleSaveDayToLibrary}
              disabled={savingLibraryNote || savedToLibrary}
              className="px-3 py-1.5 rounded-xl border border-[#DFC9A3] dark:border-[#463722] text-[#7B531A] dark:text-[#DFB164] hover:bg-[#FAF4E8] dark:hover:bg-[#241D14] text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              {savedToLibrary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Saved to Study Library</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>
                    {savingLibraryNote ? "Saving..." : "Save to Study Library"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Complete Step & Advance Along Path */}
        <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={() => handleToggleDayComplete(selectedDay)}
            className={`flex-1 py-3 px-4 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition ${
              isCompleted
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-gradient-to-r from-[#9A6B24] via-[#B88435] to-[#9A6B24] hover:brightness-105 text-white"
            }`}
          >
            {isCompleted ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Day {selectedDay.dayNumber} Completed ✓</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  Complete Day {selectedDay.dayNumber} &amp; Light the Path
                </span>
              </>
            )}
          </button>

          {isCompleted && nextDay && (
            <button
              type="button"
              onClick={() => {
                handleSelectStep(nextDay);
                scrollToStep(nextDay.id);
              }}
              className="py-3 px-4 rounded-2xl border border-[#DFB164] bg-[#FAF4E8] dark:bg-[#292117] text-[#7B531A] dark:text-[#F2CA7E] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition"
            >
              <span>Day {nextDay.dayNumber}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto pb-16 space-y-5 sm:space-y-6">
      {/* 1. Interactive 5-Candle Advent Wreath Sanctuary Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#16110D] via-[#231911] to-[#120E0A] border border-[#DFB164]/40 text-[#FAF7F2] shadow-xl p-4 sm:p-6">
        {/* Dynamic ambient room candlelight that brightens as more candles are lit (0..5) */}
        <div
          aria-hidden="true"
          style={{
            opacity: 0.22 + litCount * 0.14,
          }}
          className="pointer-events-none absolute left-1/2 -top-16 -translate-x-1/2 w-[520px] h-[300px] rounded-full bg-[radial-gradient(ellipse,rgba(251,191,36,0.42),rgba(217,119,6,0.14)_52%,transparent_75%)] transition-opacity duration-700"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left / Top: Interactive Evergreen Wreath & 5 Candles */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-1">
              <div>
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[#F2CA7E] inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 fill-[#F59E0B] text-[#FDE68A]" />
                  <span>Advent {activeYear} · Wreath &amp; Lantern Path</span>
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAF7F2] mt-0.5">
                  Walk Toward the Light
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-white/10 border border-[#F7D58A]/30 text-[#FAE2AE] text-[11px] font-semibold">
                  {litCount}/5 Candles Lit
                </span>
                <span className="px-2.5 py-1 rounded-full bg-white/10 border border-[#F7D58A]/30 text-[#FAE2AE] text-[11px] font-semibold">
                  {completedCount}/{schedule.length} Days
                </span>
              </div>
            </div>

            <p className="w-full text-xs text-[#D7C9B4] mb-1">
              Tap any candle on the wreath to light it and read its Advent
              blessing, then follow the stepping stones below through Christmas
              Day.
            </p>

            {/* Interactive SVG Wreath */}
            <div className="w-full max-w-[430px] mx-auto">
              <svg
                viewBox="0 0 420 268"
                className="w-full h-auto select-none overflow-visible"
                role="img"
                aria-label="Interactive five-candle Advent wreath"
              >
                <defs>
                  {ADVENT_CANDLES.map((c) => (
                    <linearGradient
                      key={`grad-${c.id}`}
                      id={`wax-${c.id}`}
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor={c.waxGradient[0]} />
                      <stop offset="55%" stopColor={c.waxGradient[1]} />
                      <stop offset="100%" stopColor={c.waxGradient[2]} />
                    </linearGradient>
                  ))}
                  <radialGradient id="candle-halo" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.85" />
                    <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="wreath-table-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Warm tabletop reflection */}
                <ellipse
                  cx="210"
                  cy="218"
                  rx="172"
                  ry="42"
                  fill="url(#wreath-table-glow)"
                  opacity={0.35 + litCount * 0.13}
                />
                <ellipse
                  cx="210"
                  cy="214"
                  rx="154"
                  ry="38"
                  fill="rgba(0,0,0,0.48)"
                />

                {/* Layered Evergreen Boughs */}
                <ellipse
                  cx="210"
                  cy="202"
                  rx="146"
                  ry="36"
                  fill="none"
                  stroke="#133422"
                  strokeWidth="30"
                />
                <ellipse
                  cx="210"
                  cy="199"
                  rx="146"
                  ry="35"
                  fill="none"
                  stroke="#1D4D32"
                  strokeWidth="20"
                  strokeDasharray="19 7"
                  strokeLinecap="round"
                />
                <ellipse
                  cx="210"
                  cy="197"
                  rx="143"
                  ry="33"
                  fill="none"
                  stroke="#2C6E48"
                  strokeWidth="9"
                  strokeDasharray="9 15"
                  strokeLinecap="round"
                />
                <ellipse
                  cx="210"
                  cy="203"
                  rx="122"
                  ry="24"
                  fill="rgba(12, 9, 7, 0.55)"
                  stroke="#0F291B"
                  strokeWidth="3"
                />

                {/* Holly & Gold Berry Accents around the Evergreen Ring */}
                {[
                  { x: 68, y: 202 },
                  { x: 114, y: 225 },
                  { x: 210, y: 234 },
                  { x: 306, y: 225 },
                  { x: 352, y: 202 },
                  { x: 162, y: 170 },
                  { x: 258, y: 170 },
                ].map((b, idx) => (
                  <g key={`berry-${idx}`}>
                    <circle cx={b.x - 3} cy={b.y} r="3.2" fill="#DC2626" />
                    <circle cx={b.x + 3} cy={b.y + 1.5} r="2.8" fill="#B91C1C" />
                    <circle cx={b.x} cy={b.y - 3} r="2.4" fill="#F59E0B" />
                  </g>
                ))}

                {/* 5 Interactive Candles in Back-to-Front Depth Order */}
                {WREATH_PAINT_ORDER.map((candleId, idx) => {
                  const slot = WREATH_CANDLE_SLOTS[candleId];
                  const meta = candleById.get(candleId)!;
                  const isLit = litSet.has(candleId);
                  const isFocused = focusedCandleId === candleId;
                  const topY = slot.baseY - slot.height;
                  const halfW = slot.width / 2;

                  return (
                    <g
                      key={candleId}
                      role="button"
                      tabIndex={0}
                      aria-label={`${meta.theme} candle (${
                        isLit ? "lit" : "unlit"
                      })`}
                      onClick={() => handleWreathCandleClick(candleId)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleWreathCandleClick(candleId);
                        }
                      }}
                      className="cursor-pointer group focus:outline-none"
                    >
                      {/* Warm Halo Behind Flame when Lit */}
                      {isLit && (
                        <circle
                          cx={slot.cx}
                          cy={topY - 18}
                          r={candleId === "christ" ? 42 : 34}
                          fill="url(#candle-halo)"
                          className="advent-halo-pulse"
                        />
                      )}

                      {/* Brass Holder Saucer */}
                      <ellipse
                        cx={slot.cx}
                        cy={slot.baseY + 3}
                        rx={halfW + 6}
                        ry="6"
                        fill="#785118"
                        stroke="#DFB164"
                        strokeWidth="1.2"
                      />

                      {/* Candle Pillar Body */}
                      <rect
                        x={slot.cx - halfW}
                        y={topY}
                        width={slot.width}
                        height={slot.height}
                        rx="5"
                        fill={`url(#wax-${candleId})`}
                        stroke={
                          isFocused
                            ? "#FDE68A"
                            : "rgba(255, 255, 255, 0.22)"
                        }
                        strokeWidth={isFocused ? "2" : "1"}
                      />

                      {/* Subtle Specular Wax Sheen */}
                      <rect
                        x={slot.cx - halfW + 3}
                        y={topY + 4}
                        width="4"
                        height={slot.height - 8}
                        rx="2"
                        fill="rgba(255,255,255,0.22)"
                      />

                      {/* Gold Cross Emblem on Center Christ Candle */}
                      {candleId === "christ" && (
                        <g opacity="0.82">
                          <rect
                            x={slot.cx - 1.4}
                            y={topY + 28}
                            width="2.8"
                            height="24"
                            rx="1"
                            fill="#B45309"
                          />
                          <rect
                            x={slot.cx - 7.5}
                            y={topY + 35}
                            width="15"
                            height="2.8"
                            rx="1"
                            fill="#B45309"
                          />
                        </g>
                      )}

                      {/* Top Wax Rim (warm glowing wax pool when lit) */}
                      <ellipse
                        cx={slot.cx}
                        cy={topY}
                        rx={halfW}
                        ry="4.2"
                        fill={isLit ? "#FEF3C7" : meta.waxGradient[0]}
                      />

                      {/* Candle Wick */}
                      <line
                        x1={slot.cx}
                        y1={topY}
                        x2={slot.cx}
                        y2={topY - 7}
                        stroke={isLit ? "#451A03" : "#A8A29E"}
                        strokeWidth="2"
                        strokeLinecap="round"
                      />

                      {/* Animated Multi-Layer Flame when Lit */}
                      {isLit ? (
                        <g
                          className={
                            idx % 2 === 0
                              ? "advent-flame-flicker"
                              : "advent-flame-flicker-alt"
                          }
                        >
                          {/* Outer Amber Teardrop */}
                          <path
                            d={`M ${slot.cx} ${
                              topY - (candleId === "christ" ? 34 : 29)
                            } C ${slot.cx + 9} ${topY - 18}, ${slot.cx + 8} ${
                              topY - 6
                            }, ${slot.cx} ${topY - 5} C ${slot.cx - 8} ${
                              topY - 6
                            }, ${slot.cx - 9} ${topY - 18}, ${slot.cx} ${
                              topY - (candleId === "christ" ? 34 : 29)
                            } Z`}
                            fill="#F59E0B"
                          />
                          {/* Inner Golden Teardrop */}
                          <path
                            d={`M ${slot.cx} ${
                              topY - (candleId === "christ" ? 26 : 22)
                            } C ${slot.cx + 5.5} ${topY - 15}, ${slot.cx + 5} ${
                              topY - 7
                            }, ${slot.cx} ${topY - 6} C ${slot.cx - 5} ${
                              topY - 7
                            }, ${slot.cx - 5.5} ${topY - 15}, ${slot.cx} ${
                              topY - (candleId === "christ" ? 26 : 22)
                            } Z`}
                            fill="#FDE68A"
                          />
                          {/* White-Hot Core */}
                          <ellipse
                            cx={slot.cx}
                            cy={topY - 10}
                            rx="2.5"
                            ry="4.5"
                            fill="#FFFBEB"
                          />
                        </g>
                      ) : (
                        /* Subtle unlit hover spark hint */
                        <circle
                          cx={slot.cx}
                          cy={topY - 11}
                          r="4"
                          fill="rgba(253, 230, 138, 0.18)"
                          className="group-hover:fill-amber-300/60 transition"
                        />
                      )}

                      {/* Candle Label Chip */}
                      <g
                        transform={`translate(${slot.cx}, ${
                          candleId === "joy" || candleId === "love"
                            ? slot.baseY + 24
                            : candleId === "christ"
                            ? slot.baseY + 21
                            : slot.baseY - slot.height - (isLit ? 42 : 20)
                        })`}
                      >
                        <rect
                          x="-31"
                          y="-9"
                          width="62"
                          height="17"
                          rx="8.5"
                          fill={
                            isFocused
                              ? "rgba(223, 177, 100, 0.95)"
                              : "rgba(18, 14, 10, 0.82)"
                          }
                          stroke={
                            isLit
                              ? "rgba(253, 230, 138, 0.75)"
                              : "rgba(255,255,255,0.18)"
                          }
                          strokeWidth="1"
                        />
                        <text
                          x="0"
                          y="3"
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill={isFocused ? "#141210" : "#FAF7F2"}
                        >
                          {slot.shortTag}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* 5 Quick-Select Candle Pills */}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              {ADVENT_CANDLES.map((c) => {
                const isLit = litSet.has(c.id);
                const isFocused = focusedCandleId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFocusedCandleId(c.id)}
                    className={`px-2.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                      isFocused
                        ? "bg-[#FAF7F2] text-[#141210] border-[#FDE68A] shadow-sm"
                        : "bg-white/[0.08] text-[#EDE3D2] border-white/15 hover:bg-white/15"
                    }`}
                  >
                    <span
                      style={{ backgroundColor: c.badgeColor }}
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                    />
                    <span>
                      {c.id === "christ" ? "Christ" : `${c.weekNumber}. ${c.theme}`}
                    </span>
                    {isLit && (
                      <Flame className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right / Bottom: Focused Candle Liturgy & Blessing Card */}
          <div className="lg:col-span-5 rounded-2xl p-4 sm:p-5 bg-white/[0.06] backdrop-blur-sm border border-[#F7D58A]/25 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  style={{ backgroundColor: focusedCandle.badgeColor }}
                  className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white"
                >
                  {focusedCandle.id === "christ"
                    ? "Christmas Day"
                    : `Week ${focusedCandle.weekNumber} of Advent`}
                </span>
                <h2 className="font-serif text-xl font-semibold text-[#FAF7F2] mt-1">
                  {focusedCandle.theme} · {focusedCandle.traditionalName}
                </h2>
                <p className="text-xs text-[#D5C7B2]">
                  {focusedCandle.subtitle}
                </p>
              </div>
            </div>

            <div className="rounded-xl p-3 bg-black/25 border border-white/10 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#F2CA7E]">
                {focusedCandle.keyVerseRef}
              </p>
              <p className="font-serif italic text-xs leading-relaxed text-[#F5EDE0]">
                &ldquo;{focusedCandle.keyVerseQuote}&rdquo;
              </p>
            </div>

            <div className="space-y-1.5 text-xs leading-relaxed">
              <p className="text-[#E7DAC6]">{focusedCandle.liturgyCall}</p>
              <p className="font-serif italic text-[#FAE2AE]">
                Prayer: &ldquo;{focusedCandle.liturgyResponse}&rdquo;
              </p>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleCandle(focusedCandle.id)}
                className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                  focusedCandleIsLit
                    ? "bg-[#DFB164]/25 border border-[#FDE68A]/60 text-[#FDE68A] hover:bg-[#DFB164]/35"
                    : "bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-[#141210] shadow-md hover:brightness-105"
                }`}
              >
                <Flame
                  className={`w-4 h-4 ${
                    focusedCandleIsLit ? "fill-[#FDE68A]" : "fill-current"
                  }`}
                />
                <span>
                  {focusedCandleIsLit
                    ? `${focusedCandle.theme} Candle Lit ✓ (Tap to Unlight)`
                    : `Light the ${focusedCandle.theme} Candle`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Quick-Open Today's / Selected Step Bar */}
      {selectedDay && (
        <div className="lg:hidden rounded-2xl p-3.5 bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6B24] dark:text-[#DFB164]">
              {selectedDay.isToday
                ? `Today's Step · Day ${selectedDay.dayNumber}`
                : `Selected · Day ${selectedDay.dayNumber} (${selectedDay.dateLabel})`}
            </p>
            <p className="font-serif text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8] truncate">
              {selectedDay.title}
            </p>
            <p className="text-[11px] text-[#6B635B] dark:text-[#A39A90] truncate">
              {selectedDay.scriptureRef} · {selectedDay.wordGem.word} (
              {selectedDay.wordGem.transliteration})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-[#9A6B24] text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1 shadow-sm"
          >
            <span>Open</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Main Split Workspace: Winding Lantern Stepping-Stone Path (Left) + Daily Study Sanctuary (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Winding Lantern Footpath */}
        <section className="lg:col-span-5 rounded-3xl bg-[#FDFCFA] dark:bg-[#1A1714] border border-[#E6DCCB] dark:border-[#2E2822] shadow-sm overflow-hidden">
          {/* Path Header & Progress Bar */}
          <div className="p-4 sm:p-5 border-b border-[#EFE8DC] dark:border-[#2A2520] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9A6B24] dark:text-[#DFB164]">
                  {schedule[0]?.dateLabel} – Dec 25
                </p>
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#1C1917] dark:text-[#F5F0E8]">
                  The Advent Walking Path
                </h2>
              </div>

              {todayStep && (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectStep(todayStep, { openSheetOnMobile: false });
                    scrollToStep(todayStep.id);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#FAF4E8] dark:bg-[#2B2217] border border-[#DFC9A3] dark:border-[#4D3B22] text-[#7B531A] dark:text-[#F2CA7E] text-xs font-semibold shrink-0 hover:brightness-95 transition"
                >
                  Jump to Today
                </button>
              )}
            </div>

            {/* Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#6B635B] dark:text-[#A39A90]">
                <span>
                  {completedCount} of {schedule.length} stepping stones lit
                </span>
                <span className="font-semibold text-[#9A6B24] dark:text-[#DFB164]">
                  {pctComplete}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EFE8DC] dark:bg-[#2A2520] overflow-hidden">
                <div
                  style={{ width: `${pctComplete}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#9A6B24] via-[#DFB164] to-[#F59E0B] transition-all duration-500"
                />
              </div>
            </div>
          </div>

          {/* Winding Stepping-Stone Trail Canvas */}
          <div className="px-3 py-4 bg-[radial-gradient(circle_at_top,rgba(223,177,100,0.10),transparent_60%)]">
            <div
              style={{ height: `${pathLayout.totalHeight}px` }}
              className="relative w-full max-w-[380px] mx-auto select-none"
            >
              {/* Continuous Cubic-Bezier Footpath SVG */}
              <svg
                viewBox={`0 0 ${PATH_VIEW_WIDTH} ${pathLayout.totalHeight}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
                aria-hidden="true"
              >
                {/* Subtle Starlight Accents Along the Trail Margins */}
                {pathLayout.nodes
                  .filter((_, idx) => idx % 3 === 1)
                  .map((n) => {
                    const starX = n.x > 190 ? 48 : 332;
                    return (
                      <g
                        key={`star-${n.day.id}`}
                        opacity="0.32"
                        transform={`translate(${starX}, ${n.y - 12})`}
                      >
                        <circle cx="0" cy="0" r="2" fill="#DFB164" />
                        <circle cx="8" cy="14" r="1.3" fill="#B88435" />
                      </g>
                    );
                  })}

                {/* Unlit / Base Trail Segments */}
                {pathLayout.nodes.slice(0, -1).map((curr, idx) => {
                  const next = pathLayout.nodes[idx + 1];
                  const midY = (curr.y + next.y) / 2;
                  const d = `M ${curr.x} ${curr.y} C ${curr.x} ${midY}, ${next.x} ${midY}, ${next.x} ${next.y}`;
                  const segmentLit = completedSet.has(curr.day.id);

                  return (
                    <g key={`seg-${curr.day.id}`}>
                      {/* Soft Stone Trail Bed */}
                      <path
                        d={d}
                        fill="none"
                        stroke="rgba(154, 107, 36, 0.16)"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                      {segmentLit ? (
                        <>
                          {/* Warm Lantern Path Halo */}
                          <path
                            d={d}
                            fill="none"
                            stroke="rgba(245, 158, 11, 0.34)"
                            strokeWidth="16"
                            strokeLinecap="round"
                          />
                          {/* Lit Golden Trail */}
                          <path
                            d={d}
                            fill="none"
                            stroke="#DFB164"
                            strokeWidth="5.5"
                            strokeLinecap="round"
                          />
                        </>
                      ) : (
                        /* Upcoming Dashed Footsteps */
                        <path
                          d={d}
                          fill="none"
                          stroke="rgba(140, 122, 101, 0.55)"
                          strokeWidth="3"
                          strokeDasharray="6 9"
                          strokeLinecap="round"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Week Chapter Gate Banners + Interactive Stepping Stones */}
              {pathLayout.nodes.map(({ day, x, y, gateAbove }) => {
                const candle = candleById.get(day.candleId) || ADVENT_CANDLES[0];
                const isDone = completedSet.has(day.id);
                const isSelected = selectedDay?.id === day.id;
                const isMilestone = Boolean(
                  day.isCandleLightingDay || day.isChristmasDay
                );
                const leftPct = `${(x / PATH_VIEW_WIDTH) * 100}%`;

                return (
                  <React.Fragment key={day.id}>
                    {/* Chapter Gate Ribbon */}
                    {gateAbove && (
                      <div
                        style={{ top: `${gateAbove.y}px` }}
                        className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-max max-w-[92%]"
                      >
                        <button
                          type="button"
                          onClick={() => setFocusedCandleId(gateAbove.candle.id)}
                          className="px-3.5 py-1 rounded-full bg-[#1E1711] dark:bg-[#271F17] border border-[#DFB164]/55 text-[#FAF7F2] shadow-md inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide hover:border-[#FDE68A] transition"
                        >
                          <span
                            style={{
                              backgroundColor: gateAbove.candle.badgeColor,
                            }}
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                          />
                          <span>
                            {gateAbove.candle.id === "christ"
                              ? "Christmas Day · Christ the Light"
                              : `Week ${gateAbove.candle.weekNumber} · Candle of ${gateAbove.candle.theme}`}
                          </span>
                          {litSet.has(gateAbove.candle.id) && (
                            <Flame className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                          )}
                        </button>
                      </div>
                    )}

                    {/* Stepping Stone Node */}
                    <div
                      style={{ left: leftPct, top: `${y}px` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
                    >
                      {/* Pulsing Beacon Ring on Today's Stone */}
                      {day.isToday && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F59E0B] animate-pulse-ring"
                        />
                      )}

                      <button
                        ref={(el) => {
                          stepRefs.current[day.id] = el;
                        }}
                        type="button"
                        onClick={() =>
                          handleSelectStep(day, { openSheetOnMobile: true })
                        }
                        aria-label={`Day ${day.dayNumber}, ${day.dateLabel}: ${day.title}`}
                        style={
                          isDone
                            ? {
                                background:
                                  "linear-gradient(135deg, #F59E0B 0%, #B88435 100%)",
                              }
                            : isMilestone
                            ? {
                                borderColor: candle.badgeColor,
                              }
                            : undefined
                        }
                        className={`relative flex items-center justify-center rounded-full transition-transform active:scale-95 ${
                          isMilestone ? "w-16 h-16" : "w-[52px] h-[52px]"
                        } ${
                          isDone
                            ? "text-white border-2 border-[#FDE68A] shadow-[0_0_20px_rgba(245,158,11,0.45)]"
                            : day.isToday
                            ? "bg-[#241A10] text-[#FDE68A] border-2 border-[#F59E0B] shadow-[0_0_18px_rgba(245,158,11,0.4)]"
                            : "bg-[#FDFCFA] dark:bg-[#241F1A] text-[#433C35] dark:text-[#E5DDD2] border-2 border-[#D8CBB8] dark:border-[#3E362E] hover:border-[#B88435] shadow-sm"
                        } ${
                          isSelected
                            ? "ring-4 ring-[#DFB164]/45 scale-105"
                            : "hover:scale-105"
                        }`}
                      >
                        {day.isChristmasDay ? (
                          <Star
                            className={`w-6 h-6 ${
                              isDone
                                ? "fill-white text-white"
                                : "fill-[#F59E0B] text-[#F59E0B]"
                            }`}
                          />
                        ) : isDone ? (
                          <Check className="w-5 h-5 stroke-[2.8]" />
                        ) : day.isCandleLightingDay ? (
                          <Flame
                            style={{
                              color: day.isToday ? "#FDE68A" : candle.badgeColor,
                            }}
                            className="w-5 h-5 fill-current"
                          />
                        ) : day.isToday ? (
                          <Flame className="w-5 h-5 fill-[#F59E0B] text-[#FDE68A]" />
                        ) : (
                          <span className="font-serif text-sm font-bold">
                            {day.dayNumber}
                          </span>
                        )}
                      </button>

                      {/* Compact Stepping-Stone Caption Pill */}
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectStep(day, { openSheetOnMobile: true })
                        }
                        className={`mt-1 px-2 py-0.5 rounded-lg text-center max-w-[136px] transition ${
                          isSelected
                            ? "bg-[#F7EAD0] dark:bg-[#33281A] text-[#6E4912] dark:text-[#F5D491]"
                            : "bg-[#FDFCFA]/90 dark:bg-[#1A1714]/90 text-[#574F47] dark:text-[#BFB5A8]"
                        }`}
                      >
                        <span className="block text-[10px] font-bold leading-tight truncate">
                          {day.isToday
                            ? `Today · ${day.dateLabel.replace(/^[A-Za-z]+,\s*/, "")}`
                            : `Day ${day.dayNumber} · ${day.dateLabel.replace(
                                /^[A-Za-z]+,\s*/,
                                ""
                              )}`}
                        </span>
                        <span className="block text-[10px] leading-tight truncate opacity-85">
                          {day.scriptureRef}
                        </span>
                      </button>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Column: Sticky Daily Devotional & Study Sanctuary Card */}
        <section
          ref={devotionalCardRef}
          className="lg:col-span-7 lg:sticky lg:top-6 rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] shadow-md p-4 sm:p-6"
        >
          {renderDevotionalBody(false)}
        </section>
      </div>

      {/* Mobile Slide-Up Devotional Sheet when Tapping Any Stone on the Path */}
      {mobileSheetOpen && selectedDay && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full max-h-[88vh] overflow-y-auto rounded-t-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border-t border-[#DFB164]/45 p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#D6C9B6] dark:bg-[#3B332B] mx-auto mb-3" />
            {renderDevotionalBody(true)}
          </div>
        </div>
      )}
    </div>
  );
}
