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
  Bookmark,
  X,
  ArrowRight,
  PenLine,
} from "lucide-react";
import { AdventCandleId, AppSettings, StudyNote } from "@/lib/types";
import {
  ADVENT_CANDLES,
  AdventCandleMeta,
  ScheduledAdventDay,
  buildAdventSchedule,
  resolveActiveAdventYear,
  toLocalIsoDate,
} from "@/lib/advent-data";
import { ADVENT_PLAN } from "@/lib/plans/registry";
import { PlanProgressOp } from "@/lib/plans/types";
import { usePlanProgress } from "@/lib/plans/usePlanProgress";
import { useLocalClock } from "@/lib/useLocalClock";
import { useReducedMotion } from "@/lib/useReducedMotion";
import {
  PlanJournalCard,
  useJournalDraft,
} from "@/components/plans/PlanJournalCard";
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
  /** Updates an existing Study Library note; resolves null if it no longer exists. */
  onUpdateStudyNote: (
    id: string,
    updates: Partial<StudyNote>
  ) => Promise<StudyNote | null>;
  /** Returns to the Reading Plans hub. */
  onBackToPlans?: () => void;
}

/**
 * Exact coordinates mapped onto our 460x296 sanctuary SVG where
 * /advent-wreath.jpg sits at x=0, y=40, width=460, height=256
 * (measured evergreen ring bounds: X 20.4%..79.6%, Y 19.2%..82.6%).
 */
const WREATH_CANDLE_SLOTS: Record<
  AdventCandleId,
  { cx: number; baseY: number; width: number; height: number; shortTag: string }
> = {
  hope: { cx: 134, baseY: 156, width: 25, height: 74, shortTag: "1 · Hope" },
  peace: { cx: 326, baseY: 156, width: 25, height: 74, shortTag: "2 · Peace" },
  christ: {
    cx: 230,
    baseY: 180,
    width: 33,
    height: 94,
    shortTag: "★ Christ",
  },
  joy: { cx: 164, baseY: 204, width: 25, height: 68, shortTag: "3 · Joy" },
  love: { cx: 296, baseY: 204, width: 25, height: 68, shortTag: "4 · Love" },
};

// Back-to-front painter's order for natural 3D depth on the realistic evergreen wreath
const WREATH_PAINT_ORDER: AdventCandleId[] = [
  "hope",
  "peace",
  "christ",
  "joy",
  "love",
];

// Gentle left-side S-curve lane offsets (in px) for the 36px numbered circles
const FOOTSTEP_LANE_OFFSETS = [8, 28, 44, 26, 6, 24, 38];

const WEEK_LABELS: Record<
  AdventCandleId,
  { numeral: string; kicker: string; heading: string; whisper: string }
> = {
  hope: {
    numeral: "I",
    kicker: "First Week of Advent",
    heading: "Hope",
    whisper: "Watching & waiting for the promised Light",
  },
  peace: {
    numeral: "II",
    kicker: "Second Week of Advent",
    heading: "Peace",
    whisper: "Preparing room for the Prince of Peace",
  },
  joy: {
    numeral: "III",
    kicker: "Third Week · Gaudete",
    heading: "Joy",
    whisper: "Good news of great joy for all people",
  },
  love: {
    numeral: "IV",
    kicker: "Fourth Week of Advent",
    heading: "Love",
    whisper: "God's redeeming love drawing near as Immanuel",
  },
  christ: {
    numeral: "✦",
    kicker: "December 25 · Nativity",
    heading: "Christ the Light",
    whisper: "The Word became flesh and dwelt among us",
  },
};

function buildFlameKeyframes(cx: number, topY: number, h: number): string {
  const bY = topY - 5;
  const frames = [
    // 1. Balanced upright
    { tipX: 0, tipY: -h, rBelly: 8.6, lBelly: -8.6, midY: -h * 0.56 },
    // 2. Draft right + taller stretch
    { tipX: 3.8, tipY: -(h + 5.2), rBelly: 9.8, lBelly: -6.8, midY: -h * 0.62 },
    // 3. Dip lower + slight left lean
    { tipX: -2.6, tipY: -(h - 3.8), rBelly: 7.4, lBelly: -9.2, midY: -h * 0.5 },
    // 4. Tall narrow upward tongue
    { tipX: 1.6, tipY: -(h + 6.0), rBelly: 7.2, lBelly: -7.5, midY: -h * 0.64 },
    // 5. Draft left sway
    { tipX: -4.1, tipY: -(h + 2.4), rBelly: 6.8, lBelly: -9.9, midY: -h * 0.58 },
    // 6. Settling flicker right
    { tipX: 2.2, tipY: -(h - 2.2), rBelly: 8.9, lBelly: -7.8, midY: -h * 0.53 },
  ];

  const closed = [...frames, frames[0]];
  return closed
    .map(
      (f) =>
        `M ${cx + f.tipX} ${topY + f.tipY} C ${cx + f.rBelly} ${
          topY + f.midY
        }, ${cx + f.rBelly * 0.9} ${topY - 6.5}, ${cx} ${bY} C ${
          cx + f.lBelly * 0.9
        } ${topY - 6.5}, ${cx + f.lBelly} ${topY + f.midY}, ${cx + f.tipX} ${
          topY + f.tipY
        } Z`
    )
    .join(" ; ");
}

function LiveCandleFlame({
  cx,
  topY,
  isChrist,
  seed,
  animated = true,
}: {
  cx: number;
  topY: number;
  isChrist: boolean;
  seed: number;
  /** False when the reader prefers reduced motion: the flame is drawn still. */
  animated?: boolean;
}) {
  const outerH = isChrist ? 35 : 29;
  const innerH = isChrist ? 25 : 21;
  const outerValues = useMemo(
    () => buildFlameKeyframes(cx, topY, outerH),
    [cx, topY, outerH]
  );
  const innerValues = useMemo(
    () => buildFlameKeyframes(cx, topY - 1, innerH),
    [cx, topY, innerH]
  );

  const outerDur = `${(0.82 + seed * 0.13).toFixed(2)}s`;
  const innerDur = `${(0.54 + seed * 0.09).toFixed(2)}s`;
  const coreDur = `${(0.38 + seed * 0.07).toFixed(2)}s`;
  const haloDur = `${(1.18 + seed * 0.19).toFixed(2)}s`;

  return (
    <g>
      {/* Breathing Warm Candlelight Halo */}
      <circle
        cx={cx}
        cy={topY - 19}
        r={isChrist ? 46 : 38}
        fill="url(#candle-halo)"
      >
        {animated && (
          <animate
            attributeName="r"
            values={isChrist ? "42;51;44;53;42" : "34;42;36;44;34"}
            dur={haloDur}
            repeatCount="indefinite"
          />
        )}
        {animated && (
          <animate
            attributeName="opacity"
            values="0.62;0.96;0.70;1;0.62"
            dur={outerDur}
            repeatCount="indefinite"
          />
        )}
      </circle>

      {/* Outer Dancing Amber-Gold Flame */}
      <path d={outerValues.split(" ; ")[0]} fill="url(#outer-flame-grad)">
        {animated && (
          <animate
            attributeName="d"
            values={outerValues}
            dur={outerDur}
            repeatCount="indefinite"
          />
        )}
      </path>

      {/* Inner Bright Golden Flame Tongue */}
      <path d={innerValues.split(" ; ")[0]} fill="#FDE68A" opacity="0.95">
        {animated && (
          <animate
            attributeName="d"
            values={innerValues}
            dur={innerDur}
            repeatCount="indefinite"
          />
        )}
      </path>

      {/* Shimmering White-Hot Core */}
      <ellipse cx={cx} cy={topY - 10.5} rx="2.7" ry="5" fill="#FFFDF5">
        {animated && (
          <animate
            attributeName="ry"
            values="4.2;5.8;3.9;5.5;4.2"
            dur={coreDur}
            repeatCount="indefinite"
          />
        )}
        {animated && (
          <animate
            attributeName="rx"
            values="2.4;3.0;2.2;2.9;2.4"
            dur={coreDur}
            repeatCount="indefinite"
          />
        )}
      </ellipse>

      {/* Glowing Wick Ember */}
      <circle cx={cx} cy={topY - 6.5} r="1.5" fill="#EA580C" />
    </g>
  );
}

/**
 * Tiny pair of illustrated footsteps (left stride + right stride)
 * oriented downward along the walking trail between consecutive days.
 */
function TrailFootprints({
  dx,
  lit,
}: {
  dx: number;
  lit: boolean;
}) {
  // With toes drawn pointing straight down (+Y), negative CSS rotation turns toward bottom-right (+X)
  const angleDeg = Math.round(-Math.atan2(dx, 76) * (180 / Math.PI) * 0.72);
  const color = lit ? "#DFB164" : "#A6947A";

  return (
    <svg
      viewBox="0 0 24 24"
      style={{ transform: `rotate(${angleDeg}deg)` }}
      className="w-[18px] h-[18px] overflow-visible"
      aria-hidden="true"
    >
      {/* Left foot: heel + forefoot */}
      <g fill={color} opacity={lit ? 0.95 : 0.72}>
        <ellipse cx="8.6" cy="5.6" rx="1.65" ry="1.45" />
        <ellipse
          cx="8.3"
          cy="10.0"
          rx="2.15"
          ry="2.85"
          transform="rotate(-5 8.3 10)"
        />
      </g>
      {/* Right foot: heel + forefoot half a pace ahead */}
      <g fill={color} opacity={lit ? 0.95 : 0.72}>
        <ellipse cx="15.4" cy="12.2" rx="1.65" ry="1.45" />
        <ellipse
          cx="15.7"
          cy="16.6"
          rx="2.15"
          ry="2.85"
          transform="rotate(5 15.7 16.6)"
        />
      </g>
    </svg>
  );
}

function AdventChapterThreshold({
  candle,
  isFirst,
  onSelectCandle,
}: {
  candle: AdventCandleMeta;
  isFirst: boolean;
  onSelectCandle: () => void;
}) {
  const meta = WEEK_LABELS[candle.id];
  const isChrist = candle.id === "christ";
  const gradId = `chapter-arc-${candle.id}`;
  const swashId = `chapter-swash-${candle.id}`;

  return (
    <div className={isFirst ? "pt-1 pb-2" : "pt-5 pb-2"}>
      {/* Organic Curved Starlight Horizon Arc Between Weeks (No Box / Straight Line) */}
      {!isFirst && (
        <svg
          viewBox="0 0 340 34"
          className="w-full h-8 mb-2 overflow-visible pointer-events-none select-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#DFB164" stopOpacity="0" />
              <stop
                offset="28%"
                stopColor={candle.badgeColor}
                stopOpacity="0.45"
              />
              <stop offset="50%" stopColor="#DFB164" stopOpacity="0.85" />
              <stop
                offset="72%"
                stopColor={candle.badgeColor}
                stopOpacity="0.45"
              />
              <stop offset="100%" stopColor="#DFB164" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Gentle S-Wave Horizon Curve Echoing the Winding Footpath */}
          <path
            d="M 8 24 C 92 6, 142 6, 170 15 C 198 24, 248 24, 332 8"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="1.35"
            strokeLinecap="round"
          />

          {/* Left & Right Tiny Botanical Sprig Leaves Along the Crest */}
          <path
            d="M 150 14 Q 142 8, 135 12 Q 143 16, 150 14 Z"
            fill="#DFB164"
            opacity="0.55"
          />
          <path
            d="M 190 16 Q 198 10, 205 14 Q 197 18, 190 16 Z"
            fill="#DFB164"
            opacity="0.55"
          />

          {/* 8-Point Bethlehem Star Crest at the Center */}
          <g transform="translate(170, 15)">
            <circle r="10" fill={candle.badgeColor} opacity="0.14" />
            <path
              d="M 0 -8.5 L 1.6 -1.6 L 8.5 0 L 1.6 1.6 L 0 8.5 L -1.6 1.6 L -8.5 0 L -1.6 -1.6 Z"
              fill="#EFD091"
            />
            <path
              d="M -4.5 -4.5 L -0.8 -0.3 L -4.5 4.5 L -0.3 0.8 L 4.5 4.5 L 0.8 0.3 L 4.5 -4.5 L 0.3 -0.8 Z"
              fill={candle.badgeColor}
              opacity="0.75"
            />
          </g>
        </svg>
      )}

      {/* Open-Air Illuminated Manuscript Trailhead (Zero Rectangle / Zero Border) */}
      <button
        type="button"
        onClick={onSelectCandle}
        className="group relative w-full text-left flex items-center gap-3.5 py-1 px-1 focus:outline-none"
      >
        {/* Calligraphic Crescent + Illuminated Roman Numeral Emblem */}
        <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 52 52"
            className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
            aria-hidden="true"
          >
            {/* Delicate Open Botanical / Celestial Crescent Arc (Never a Closed Box) */}
            <path
              d="M 37 7 A 21 21 0 1 0 39 44"
              fill="none"
              stroke={candle.badgeColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M 32 10 A 17 17 0 1 0 34 41"
              fill="none"
              stroke="#DFB164"
              strokeWidth="0.9"
              strokeDasharray="2 3"
              strokeLinecap="round"
              opacity="0.65"
            />
            {/* Tiny Star Terminal at Top of Crescent */}
            <circle cx="37" cy="7" r="1.8" fill="#EFD091" />
          </svg>

          {isChrist ? (
            <svg
              viewBox="0 0 28 28"
              className="w-6 h-6 text-[#F59E0B] group-hover:scale-110 transition-transform"
              aria-hidden="true"
            >
              <path
                d="M 14 1 L 16.4 11.6 L 27 14 L 16.4 16.4 L 14 27 L 11.6 16.4 L 1 14 L 11.6 11.6 Z"
                fill="currentColor"
              />
            </svg>
          ) : (
            <span
              style={{ color: candle.badgeColor }}
              className="font-serif italic text-2xl sm:text-[26px] font-semibold leading-none tracking-tight opacity-90 dark:brightness-125 group-hover:scale-105 transition-transform"
            >
              {meta.numeral}
            </span>
          )}
        </div>

        {/* Floating Open-Air Editorial Typography + Tapered Quill Swash */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              style={{ backgroundColor: candle.badgeColor }}
              className="w-1.5 h-1.5 rotate-45 shrink-0"
              aria-hidden="true"
            />
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9A6B24] dark:text-[#EFD091]">
              {meta.kicker}
            </span>
          </div>

          <h3
            className={`font-serif italic text-[28px] sm:text-[32px] leading-[1.08] tracking-tight mt-0.5 transition-colors ${
              isChrist
                ? "text-[#9A6B24] dark:text-[#F7D994]"
                : "text-[#1C1917] dark:text-[#FAF7F2] group-hover:text-[#8C5E1A] dark:group-hover:text-[#EFD091]"
            }`}
          >
            {meta.heading}
          </h3>

          <p className="font-serif italic text-xs text-[#786E63] dark:text-[#A99E91] mt-0.5">
            {meta.whisper}
          </p>

          {/* Tapered Calligraphic Gold Flourish Under the Heading */}
          <svg
            viewBox="0 0 132 8"
            className="w-28 h-2 mt-1 overflow-visible pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={swashId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={candle.badgeColor} stopOpacity="0.8" />
                <stop offset="55%" stopColor="#DFB164" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#DFB164" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M 0 5.5 Q 44 0.5, 130 5"
              fill="none"
              stroke={`url(#${swashId})`}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </button>
    </div>
  );
}

export default function AdventView({
  initialSelectedDayId,
  onConsumedInitialDay,
  onOpenScripture,
  onSaveStudyNote,
  onUpdateStudyNote,
  onBackToPlans,
}: AdventViewProps) {
  // Local clock (null until mounted). Refreshes after midnight and on return to the app.
  const localNow = useLocalClock();
  const mounted = localNow !== null;
  const reducedMotion = useReducedMotion();
  // Deterministic stand-in until the browser clock is known, so SSR markup is stable.
  const [fallbackNow] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0);
  });
  const clientNow = localNow ?? fallbackNow;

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

  // Synced per-user progress (shared reading-plan engine)
  const {
    progress,
    status: progressStatus,
    loadError,
    saveError,
    apply,
    retrySave,
    reload,
  } = usePlanProgress(ADVENT_PLAN.id, String(activeYear));
  const loadingProgress = progressStatus === "loading";
  const progressReady = progressStatus === "ready";

  const [selectedDayId, setSelectedDayId] = useState<string>("w1-d1");
  const [focusedCandleId, setFocusedCandleId] =
    useState<AdventCandleId>("hope");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [speakingWord, setSpeakingWord] = useState(false);

  // Journal + Study Library save state for the selected day
  const [savingReflection, setSavingReflection] = useState(false);
  const [reflectionJustSaved, setReflectionJustSaved] = useState(false);
  const [reflectionError, setReflectionError] = useState<string | null>(null);
  const [savingLibraryNote, setSavingLibraryNote] = useState(false);
  const [libraryJustSaved, setLibraryJustSaved] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const stepRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const weekSectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const didAutoSelectRef = useRef(false);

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

  const savedReflection = selectedDay
    ? progress.reflections[selectedDay.id] || ""
    : "";
  const journal = useJournalDraft(selectedDay?.id, savedReflection);

  // Clear per-day save feedback when switching days
  useEffect(() => {
    setReflectionJustSaved(false);
    setReflectionError(null);
    setLibraryJustSaved(false);
    setLibraryError(null);
  }, [selectedDay?.id]);

  const litSet = useMemo(
    () => new Set<AdventCandleId>(progress.markers as AdventCandleId[]),
    [progress.markers]
  );

  const completedSet = useMemo(
    () => new Set<string>(progress.completedDays),
    [progress.completedDays]
  );

  // The Sunday (or Christmas Day) each candle is traditionally lit, for the gentle nudge
  const candleLightingDay = useMemo(() => {
    const map = new Map<AdventCandleId, ScheduledAdventDay>();
    for (const d of schedule) {
      if (d.isCandleLightingDay && !map.has(d.candleId)) map.set(d.candleId, d);
    }
    return map;
  }, [schedule]);
  const todayIso = toLocalIsoDate(clientNow);
  const candleIsEarly = (candleId: AdventCandleId) => {
    const day = candleLightingDay.get(candleId);
    return Boolean(mounted && day && day.dateIso > todayIso);
  };

  const handleToggleCandle = (candleId: AdventCandleId, forceLit?: boolean) => {
    setFocusedCandleId(candleId);
    if (!progressReady) return;
    const currentlyLit = litSet.has(candleId);
    const shouldLight = forceLit !== undefined ? forceLit : !currentlyLit;
    if (shouldLight === currentlyLit) return;
    void apply([{ op: "setMarker", markerId: candleId, on: shouldLight }]);
  };

  const handleWreathCandleClick = (candleId: AdventCandleId) => {
    const isLit = litSet.has(candleId);
    if (!isLit) {
      handleToggleCandle(candleId, true);
    } else if (focusedCandleId === candleId) {
      handleToggleCandle(candleId, false);
    } else {
      setFocusedCandleId(candleId);
    }
  };

  const handleToggleDayComplete = (day: ScheduledAdventDay) => {
    if (!progressReady) return;
    const isDone = completedSet.has(day.id);
    const ops: PlanProgressOp[] = [
      { op: "setDayComplete", dayId: day.id, completed: !isDone },
    ];
    if (!isDone && day.isCandleLightingDay && !litSet.has(day.candleId)) {
      ops.push({ op: "setMarker", markerId: day.candleId, on: true });
      setFocusedCandleId(day.candleId);
    }
    void apply(ops);
  };

  const saveJournalText = async (dayId: string, text: string): Promise<boolean> => {
    const saved = await apply([{ op: "setReflection", dayId, text }]);
    if (saved) journal.markSaved(text);
    return saved;
  };

  const handleSaveReflection = async () => {
    if (!selectedDay || !progressReady) return;
    setSavingReflection(true);
    setReflectionError(null);
    setReflectionJustSaved(false);
    try {
      const text = journal.draft.trim();
      const saved = await saveJournalText(selectedDay.id, text);
      if (saved) setReflectionJustSaved(true);
      else setReflectionError("Check your connection and try again.");
    } finally {
      setSavingReflection(false);
    }
  };

  const buildLibraryNote = (
    day: ScheduledAdventDay,
    personal: string
  ): Partial<StudyNote> => {
    const candle = candleById.get(day.candleId);
    return {
      title: `Advent · ${day.title}`,
      sourceType: "verse",
      series: `Advent ${activeYear}`,
      tags: [
        "Advent",
        candle ? `Candle of ${candle.theme}` : "Advent Path",
        day.wordGem.strongs,
      ],
      summary: day.reflection,
      keyThemes: [
        candle ? `${candle.theme} (${candle.traditionalName})` : "Advent",
        `${day.wordGem.word} (${day.wordGem.transliteration}) — ${day.wordGem.gloss}`,
      ],
      outline: [
        {
          heading: `${day.wordGem.language} Word Gem · ${day.wordGem.strongs}`,
          points: [
            `${day.wordGem.word} (${day.wordGem.transliteration}): ${day.wordGem.gloss}`,
            day.wordGem.insight,
          ],
        },
        {
          heading: "Candlelight Prayer",
          points: [day.prayer],
        },
      ],
      scriptureReferences: [
        {
          reference: day.scriptureRef,
          context: `"${day.keyVerseText}"`,
        },
      ],
      actionableTakeaways: [
        {
          id: `advent-walk-${day.id}`,
          text: day.walkStep,
          completed: completedSet.has(day.id),
        },
      ],
      reflectionQuestions: [
        "Where is Jesus inviting me to walk in His light today?",
      ],
      personalNotes:
        personal || `"${day.keyVerseText}" (${day.scriptureRef})`,
    };
  };

  const handleSaveDayToLibrary = async () => {
    if (!selectedDay || !progressReady) return;
    const day = selectedDay;
    setSavingLibraryNote(true);
    setLibraryError(null);
    setLibraryJustSaved(false);
    try {
      const personal = journal.draft.trim();
      if (personal !== (progress.reflections[day.id] || "")) {
        await saveJournalText(day.id, personal);
      }
      const payload = buildLibraryNote(day, personal);
      const existingNoteId = progress.libraryNotes[day.id];
      // Update the note saved from this day before, instead of making a duplicate.
      let saved = existingNoteId
        ? await onUpdateStudyNote(existingNoteId, payload)
        : null;
      if (!saved) saved = await onSaveStudyNote(payload);
      if (!saved) {
        setLibraryError("Could not save to your Study Library. Try again.");
        return;
      }
      if (saved.id !== existingNoteId) {
        void apply([{ op: "setLibraryNote", dayId: day.id, noteId: saved.id }]);
      }
      setLibraryJustSaved(true);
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
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
      });
    }
  };

  const todayStep = useMemo(
    () => schedule.find((d) => d.isToday) || null,
    [schedule]
  );

  // Up-next step (Today if in Advent and uncompleted, else first uncompleted day)
  const upNextDayId = useMemo(() => {
    if (todayStep && !completedSet.has(todayStep.id)) return todayStep.id;
    const firstUncompleted = schedule.find((d) => !completedSet.has(d.id));
    return firstUncompleted?.id || null;
  }, [todayStep, schedule, completedSet]);

  // Group days cleanly into the 5 Advent sections (Hope, Peace, Joy, Love, Christmas)
  const weekGroups = useMemo(() => {
    const groups: {
      candle: AdventCandleMeta;
      days: { day: ScheduledAdventDay; laneX: number }[];
    }[] = [];

    for (const candle of ADVENT_CANDLES) {
      const matching = schedule.filter((d) => d.candleId === candle.id);
      if (matching.length === 0) continue;
      groups.push({
        candle,
        days: matching.map((day, idx) => ({
          day,
          laneX: FOOTSTEP_LANE_OFFSETS[idx % FOOTSTEP_LANE_OFFSETS.length],
        })),
      });
    }
    return groups;
  }, [schedule]);

  const focusedCandle =
    candleById.get(focusedCandleId) || ADVENT_CANDLES[0];
  const focusedCandleIsLit = litSet.has(focusedCandle.id);
  const focusedCandleLightingDay = candleLightingDay.get(focusedCandle.id);
  const focusedCandleIsEarly = candleIsEarly(focusedCandle.id);
  const litCount = litSet.size;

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
        {/* Top Day Navigation & Candle Theme Kicker (No countdown numbers) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              style={{ backgroundColor: dayCandle.badgeColor }}
              className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white shadow-sm"
            >
              {dayCandle.id === "christ"
                ? "Christmas"
                : `${dayCandle.theme}`}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6B635B] dark:text-[#B5ABA0]">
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
              aria-label="Previous Advent reading"
              className="p-1.5 rounded-lg border border-[#E6DCCB] dark:border-[#332C25] text-[#574F47] dark:text-[#C8BEB2] disabled:opacity-35 hover:bg-[#F5EFE4] dark:hover:bg-[#26211C] transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!nextDay}
              onClick={() => nextDay && handleSelectStep(nextDay)}
              aria-label="Next Advent reading"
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

        {/* Sunday / Christmas Wreath Candle Callout */}
        {selectedDay.isCandleLightingDay && (
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#231A12] via-[#2F2114] to-[#1D150F] border border-[#DFB164]/45 text-[#FAF7F2] shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2CA7E]">
                  {dayCandle.traditionalName} · Wreath Ceremony
                </p>
                <p className="text-xs text-[#EDE2CE] mt-1 leading-relaxed">
                  {dayCandle.liturgyCall}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleCandle(dayCandle.id)}
                disabled={!progressReady}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition disabled:opacity-60 ${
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

        {/* Warm Parchment Scripture Card + 1-Tap Open in Bible Reader */}
        <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#F8F1E3] to-[#EFE3CB] dark:from-[#241E17] dark:to-[#1B1611] border border-[#DFCCA8] dark:border-[#3D3122]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#7A541E] dark:text-[#DFB164]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Scripture · {selectedDay.scriptureRef}</span>
            </span>
          </div>
          <blockquote className="font-serif italic text-[15px] sm:text-base leading-relaxed text-[#26211C] dark:text-[#F3ECE0] border-l-2 border-[#C8933F] pl-3.5 my-2">
            &ldquo;{selectedDay.keyVerseText}&rdquo;
          </blockquote>
          <button
            type="button"
            onClick={() => {
              setMobileSheetOpen(false);
              onOpenScripture(selectedDay.scriptureRef, {
                dayId: selectedDay.id,
                title: selectedDay.title,
              });
            }}
            className="mt-3 w-full sm:w-auto px-3.5 py-2 rounded-xl bg-[#9A6B24] hover:bg-[#7E561B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.99] transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Read {selectedDay.scriptureRef} in Bible Reader</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Devotional Reflection */}
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8C7A65] dark:text-[#A89B8C]">
            Reflection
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

        {/* Prayer & Today's Walk Step */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl p-3.5 bg-[#FAF7F2] dark:bg-[#161310] border border-[#E6DCCB] dark:border-[#2C2620]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6B24] dark:text-[#DFB164]">
              Prayer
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

        {/* Personal Journal Reflection */}
        <PlanJournalCard
          textareaId={
            inMobileSheet
              ? "advent-reflection-mobile"
              : "advent-reflection-desktop"
          }
          draft={journal.draft}
          dirty={journal.dirty}
          onDraftChange={(text) => {
            journal.setDraft(text);
            setReflectionJustSaved(false);
          }}
          onSave={handleSaveReflection}
          saving={savingReflection}
          justSaved={reflectionJustSaved}
          error={reflectionError}
          disabled={!progressReady}
          library={{
            onSave: handleSaveDayToLibrary,
            saving: savingLibraryNote,
            exists: Boolean(progress.libraryNotes[selectedDay.id]),
            justSaved: libraryJustSaved,
            error: libraryError,
          }}
        />

        {/* Mark Day Complete CTA */}
        <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={() => handleToggleDayComplete(selectedDay)}
            disabled={!progressReady}
            className={`flex-1 py-3 px-4 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition disabled:opacity-60 ${
              isCompleted
                ? "bg-[#5D5037] hover:bg-[#4E432D] text-[#FAF7F2] border border-[#DFB164]/60"
                : "bg-[#EFD091] hover:bg-[#E6C176] text-[#1C1610]"
            }`}
          >
            {isCompleted ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#EFD091]" />
                <span>✓ Read · Undo</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Mark day complete</span>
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
              className="py-3 px-4 rounded-full border border-[#DFB164] bg-[#FAF4E8] dark:bg-[#292117] text-[#7B531A] dark:text-[#F2CA7E] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition"
            >
              <span>Next reading</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto pb-16 space-y-5 sm:space-y-6">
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

      {/* Progress sync status: loading, a failed load, or a save that has not gone through */}
      {(loadingProgress || progressStatus === "error" || saveError) && (
        <div
          role={progressStatus === "error" || saveError ? "alert" : "status"}
          className={`rounded-2xl px-4 py-2.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 border ${
            progressStatus === "error" || saveError
              ? "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
              : "bg-[#FAF4E8] dark:bg-[#241D14] border-[#E6DCCB] dark:border-[#3D3122] text-[#6B635B] dark:text-[#C8BEB2]"
          }`}
        >
          <span>
            {progressStatus === "error"
              ? `Your Advent progress didn't load, so changes are paused to keep what you saved safe. ${loadError ?? ""}`
              : saveError
                ? `Your last change hasn't saved yet. ${saveError}`
                : "Loading your candles and readings…"}
          </span>
          {(progressStatus === "error" || saveError) && (
            <button
              type="button"
              onClick={() => (progressStatus === "error" ? void reload() : retrySave())}
              className="px-3 py-1 rounded-full bg-white/80 dark:bg-black/30 border border-current text-xs font-semibold"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {/* 1. Realistic Evergreen Advent Wreath + Interactive Flickering Lamp Candles */}
      <section className="relative overflow-hidden rounded-3xl bg-[#1C150D] border border-[#DFB164]/35 text-[#FAF7F2] shadow-xl p-4 sm:p-6">
        {/* Dynamic ambient candlelight glow */}
        <div
          aria-hidden="true"
          style={{
            opacity: 0.16 + litCount * 0.14,
          }}
          className="pointer-events-none absolute left-1/2 -top-16 -translate-x-1/2 w-[540px] h-[300px] rounded-full bg-[radial-gradient(ellipse,rgba(251,191,36,0.40),rgba(217,119,6,0.12)_54%,transparent_76%)] transition-opacity duration-700"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left / Top: Photorealistic Evergreen Wreath + 5 Interactive Candles */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full mb-1">
              <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[#EFD091]">
                Advent {activeYear} · Light in the Wait
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAF7F2] mt-0.5">
                The Advent Wreath
              </h1>
              <p className="text-xs text-[#CBBBA4] mt-0.5">
                Tap any candle on the evergreen wreath to light its flame and
                read that week&apos;s blessing.
              </p>
            </div>

            {/* Photorealistic Evergreen Wreath Composite SVG */}
            <div className="w-full max-w-[460px] mx-auto">
              <svg
                viewBox="0 0 460 296"
                className="w-full h-auto select-none overflow-visible"
                role="group"
                aria-label="Advent wreath with five candles. Choose a candle to light it."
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

                  <linearGradient
                    id="outer-flame-grad"
                    x1="50%"
                    y1="0%"
                    x2="50%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#FBBF24" />
                    <stop offset="55%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#D97706" />
                  </linearGradient>

                  <radialGradient id="candle-halo" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.9" />
                    <stop offset="42%" stopColor="#F59E0B" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>

                  <radialGradient id="bough-warmth" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.36" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>

                  {/* Soft radial feather mask so the realistic wreath photo melts invisibly into #1C150D */}
                  <radialGradient id="wreath-edge-fade" cx="50%" cy="52%" r="50%">
                    <stop offset="0%" stopColor="white" stopOpacity="1" />
                    <stop offset="72%" stopColor="white" stopOpacity="1" />
                    <stop offset="98%" stopColor="black" stopOpacity="0" />
                  </radialGradient>
                  <mask id="wreath-photo-mask">
                    <rect
                      x="0"
                      y="40"
                      width="460"
                      height="256"
                      fill="url(#wreath-edge-fade)"
                    />
                  </mask>
                </defs>

                {/* Realistic Evergreen Wreath Base Image */}
                <image
                  href="/advent-wreath.jpg"
                  x="0"
                  y="40"
                  width="460"
                  height="256"
                  preserveAspectRatio="xMidYMid meet"
                  mask="url(#wreath-photo-mask)"
                />

                {/* 5 Interactive Lamp Candles Mounted in Back-to-Front Depth Order */}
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
                      aria-label={`${meta.theme} candle, ${
                        isLit ? "lit" : "unlit"
                      }${
                        !isLit && candleIsEarly(candleId)
                          ? `. Traditionally lit on ${candleLightingDay.get(candleId)?.dateLabel}`
                          : ""
                      }`}
                      aria-pressed={isLit}
                      aria-disabled={!progressReady}
                      onClick={() => handleWreathCandleClick(candleId)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleWreathCandleClick(candleId);
                        }
                      }}
                      className="cursor-pointer group focus:outline-none"
                    >
                      {/* Visible keyboard focus ring */}
                      <rect
                        x={slot.cx - halfW - 8}
                        y={topY - 44}
                        width={slot.width + 16}
                        height={slot.height + 56}
                        rx="12"
                        fill="none"
                        stroke="#FDE68A"
                        strokeWidth="2.5"
                        strokeDasharray="5 4"
                        className="opacity-0 group-focus-visible:opacity-100 transition-opacity"
                        aria-hidden="true"
                      />
                      {/* Warm Golden Candlelight Cast onto Nearby Pine Needles when Lit */}
                      {isLit && (
                        <ellipse
                          cx={slot.cx}
                          cy={slot.baseY + 4}
                          rx="48"
                          ry="18"
                          fill="url(#bough-warmth)"
                        />
                      )}

                      {/* Deep Evergreen Nest Shadow Under Holder */}
                      <ellipse
                        cx={slot.cx}
                        cy={slot.baseY + 5}
                        rx={halfW + 9}
                        ry="7.5"
                        fill="rgba(8, 6, 4, 0.72)"
                      />

                      {/* Antique Brass Candle Saucer */}
                      <ellipse
                        cx={slot.cx}
                        cy={slot.baseY + 2.5}
                        rx={halfW + 5}
                        ry="5.5"
                        fill="#785118"
                        stroke="#DFB164"
                        strokeWidth="1.1"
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
                            : "rgba(255, 255, 255, 0.24)"
                        }
                        strokeWidth={isFocused ? "2" : "1"}
                      />

                      {/* Specular Wax Highlight */}
                      <rect
                        x={slot.cx - halfW + 3}
                        y={topY + 4}
                        width="3.8"
                        height={slot.height - 8}
                        rx="2"
                        fill="rgba(255,255,255,0.23)"
                      />

                      {/* Gold Cross Emblem on Center Christ Candle */}
                      {candleId === "christ" && (
                        <g opacity="0.84">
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

                      {/* Foreground Pine Needle Sprigs Tucking the Candle Base into the Wreath */}
                      <g
                        stroke="#284A26"
                        strokeWidth="2"
                        strokeLinecap="round"
                        opacity="0.9"
                      >
                        <line
                          x1={slot.cx - halfW - 4}
                          y1={slot.baseY + 6}
                          x2={slot.cx - halfW + 4}
                          y2={slot.baseY - 1}
                        />
                        <line
                          x1={slot.cx - 4}
                          y1={slot.baseY + 7}
                          x2={slot.cx - 1}
                          y2={slot.baseY}
                        />
                        <line
                          x1={slot.cx + 5}
                          y1={slot.baseY + 7}
                          x2={slot.cx + 2}
                          y2={slot.baseY}
                        />
                        <line
                          x1={slot.cx + halfW + 4}
                          y1={slot.baseY + 6}
                          x2={slot.cx + halfW - 4}
                          y2={slot.baseY - 1}
                        />
                      </g>

                      {/* Melted Wax Pool Rim */}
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

                      {/* Live Multi-Harmonic Flickering Flame when Lit */}
                      {isLit ? (
                        <LiveCandleFlame
                          cx={slot.cx}
                          topY={topY}
                          isChrist={candleId === "christ"}
                          seed={idx}
                          animated={!reducedMotion}
                        />
                      ) : (
                        <circle
                          cx={slot.cx}
                          cy={topY - 11}
                          r="4"
                          fill="rgba(253, 230, 138, 0.16)"
                          className="group-hover:fill-amber-300/60 transition"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* 5 Clean Candle Selector Pills */}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              {ADVENT_CANDLES.map((c) => {
                const isLit = litSet.has(c.id);
                const isFocused = focusedCandleId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFocusedCandleId(c.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                      isFocused
                        ? "bg-[#FAF7F2] text-[#141210] border-[#FDE68A] shadow-sm"
                        : "bg-white/[0.07] text-[#EDE3D2] border-white/15 hover:bg-white/15"
                    }`}
                  >
                    <span
                      style={{ backgroundColor: c.badgeColor }}
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                    />
                    <span>
                      {c.id === "christ" ? "Christ" : `${c.theme}`}
                    </span>
                    {isLit && (
                      <span
                        aria-label="Lit"
                        className="w-1.5 h-1.5 rounded-full bg-[#FBBF24] shadow-[0_0_6px_#F59E0B]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right / Bottom: Focused Candle Liturgy & Blessing Card */}
          <div className="lg:col-span-5 rounded-2xl p-4 sm:p-5 bg-white/[0.05] backdrop-blur-sm border border-[#F7D58A]/25 space-y-3">
            <div>
              <span
                style={{ backgroundColor: focusedCandle.badgeColor }}
                className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white"
              >
                {focusedCandle.id === "christ"
                  ? "Christmas Day"
                  : `Week ${focusedCandle.weekNumber} · ${focusedCandle.theme}`}
              </span>
              <h2 className="font-serif text-xl font-semibold text-[#FAF7F2] mt-1.5">
                {focusedCandle.traditionalName}
              </h2>
              <p className="text-xs text-[#D5C7B2]">{focusedCandle.subtitle}</p>
            </div>

            <div className="rounded-xl p-3 bg-black/30 border border-white/10 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#EFD091]">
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

            <div className="pt-1 space-y-2">
              {!focusedCandleIsLit && focusedCandleIsEarly && focusedCandleLightingDay && (
                <p className="text-[11px] sm:text-xs text-[#D5C7B2] text-center">
                  Traditionally lit on {focusedCandleLightingDay.dateLabel}. You can still light it now.
                </p>
              )}
              <button
                type="button"
                onClick={() => handleToggleCandle(focusedCandle.id)}
                disabled={!progressReady}
                className={`w-full py-2.5 px-4 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-60 ${
                  focusedCandleIsLit
                    ? "bg-[#DFB164]/20 border border-[#FDE68A]/55 text-[#FDE68A] hover:bg-[#DFB164]/30"
                    : "bg-[#EFD091] hover:bg-[#E5C075] text-[#18120B] shadow-md"
                }`}
              >
                <Flame
                  className={`w-4 h-4 ${
                    focusedCandleIsLit ? "fill-[#FDE68A]" : "fill-current"
                  }`}
                />
                <span>
                  {focusedCandleIsLit
                    ? `${focusedCandle.theme} Candle Lit · Extinguish`
                    : `Light the ${focusedCandle.theme} Candle`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Selected Reading Quick Card */}
      {selectedDay && (
        <div className="lg:hidden rounded-2xl p-3.5 bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6B24] dark:text-[#EFD091]">
              {selectedDay.isToday
                ? `Today's Reading · ${selectedDay.dateLabel}`
                : `Selected Reading · ${selectedDay.dateLabel}`}
            </p>
            <p className="font-serif text-base font-semibold text-[#1C1917] dark:text-[#F5F0E8] truncate">
              {selectedDay.title}
            </p>
            <p className="text-xs text-[#6B635B] dark:text-[#A39A90] truncate">
              {selectedDay.scriptureRef}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className="px-4 py-2 rounded-full bg-[#EFD091] text-[#1C1610] text-xs font-bold shrink-0 inline-flex items-center gap-1 shadow-sm"
          >
            <span>Open reading</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Main Split Workspace: Footstep Walking Path (Left) + Daily Reading Sanctuary (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Clean Editorial Footstep Trail (No flame icons, no day/candle counters) */}
        <section className="lg:col-span-5 rounded-3xl bg-[#FDFCFA] dark:bg-[#171411] border border-[#E6DCCB] dark:border-[#2C2620] shadow-sm overflow-hidden">
          {/* Header with Jump to Week */}
          <div className="px-5 py-4 border-b border-[#EFE8DC] dark:border-[#26211C] flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-[#FAF7F2]">
              The Advent path
            </h2>

            <div className="flex items-center gap-2 shrink-0">
              {todayStep && (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectStep(todayStep, { openSheetOnMobile: false });
                    scrollToStep(todayStep.id);
                  }}
                  className="px-2.5 py-1.5 rounded-full border border-[#DFC9A3] dark:border-[#4A3B24] text-[#7B531A] dark:text-[#EFD091] text-xs font-semibold hover:bg-[#FAF4E8] dark:hover:bg-[#241D15] transition"
                >
                  Today
                </button>
              )}
              <select
                aria-label="Jump to Advent week"
                defaultValue=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  weekSectionRefs.current[id]?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                  e.target.value = "";
                }}
                className="px-3 py-1.5 rounded-full border border-[#DFD5C5] dark:border-[#383028] bg-[#FAF7F2] dark:bg-[#211C17] text-xs font-medium text-[#3F3831] dark:text-[#E5DDD2] focus:outline-none focus:ring-2 focus:ring-[#DFB164]/40"
              >
                <option value="" disabled>
                  Jump to week
                </option>
                {weekGroups.map((g) => (
                  <option key={g.candle.id} value={g.candle.id}>
                    {WEEK_LABELS[g.candle.id].kicker} ·{" "}
                    {WEEK_LABELS[g.candle.id].heading}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 5 Week Sections with Winding Footstep Trail */}
          <div className="px-4 sm:px-5 py-4 space-y-2">
            {weekGroups.map((group, groupIdx) => {
              return (
                <div
                  key={group.candle.id}
                  ref={(el) => {
                    weekSectionRefs.current[group.candle.id] = el;
                  }}
                  className="space-y-1 scroll-mt-20"
                >
                  {/* Unboxed Illuminated Starlight & Crescent Chapter Trailhead */}
                  <AdventChapterThreshold
                    candle={group.candle}
                    isFirst={groupIdx === 0}
                    onSelectCandle={() => setFocusedCandleId(group.candle.id)}
                  />

                  {/* Winding S-Curve Footstep Steps */}
                  <div className="pt-1">
                    {group.days.map(({ day, laneX }, idx) => {
                      const isDone = completedSet.has(day.id);
                      const isCurrent = upNextDayId === day.id;
                      const isSelected = selectedDay?.id === day.id;
                      const nextInGroup =
                        idx < group.days.length - 1
                          ? group.days[idx + 1]
                          : null;

                      const currCenterX = laneX + 18;
                      const nextCenterX = nextInGroup
                        ? nextInGroup.laneX + 18
                        : currCenterX;
                      const dx = nextCenterX - currCenterX;

                      const shortDate = day.dateLabel
                        .replace(/^[A-Za-z]+,\s*/, "")
                        .toUpperCase();

                      return (
                        <div key={day.id} className="relative">
                          {/* Curved Dotted Trail + Tiny Footprints to Next Step */}
                          {nextInGroup && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute left-0 top-[32px] -bottom-[32px] w-[92px] z-0"
                            >
                              <svg
                                viewBox="0 0 92 100"
                                preserveAspectRatio="none"
                                className="w-full h-full overflow-visible"
                              >
                                {isDone ? (
                                  <path
                                    d={`M ${currCenterX} 0 C ${currCenterX} 44, ${nextCenterX} 56, ${nextCenterX} 100`}
                                    fill="none"
                                    stroke="#DFB164"
                                    strokeWidth="2.2"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                ) : (
                                  <path
                                    d={`M ${currCenterX} 0 C ${currCenterX} 44, ${nextCenterX} 56, ${nextCenterX} 100`}
                                    fill="none"
                                    stroke="rgba(166, 148, 122, 0.55)"
                                    strokeWidth="1.6"
                                    strokeDasharray="3 5"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                )}
                              </svg>

                              {/* Pair of Tiny Footsteps Centered on the Curve */}
                              <div
                                style={{
                                  left: `${(currCenterX + nextCenterX) / 2}px`,
                                  top: "50%",
                                }}
                                className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#FDFCFA] dark:bg-[#171411] flex items-center justify-center"
                              >
                                <TrailFootprints dx={dx} lit={isDone} />
                              </div>
                            </div>
                          )}

                          {/* Clickable Step Row: Numbered Circle on the Curve + Full Title & Scripture Beside It */}
                          <button
                            ref={(el) => {
                              stepRefs.current[day.id] = el;
                            }}
                            type="button"
                            onClick={() =>
                              handleSelectStep(day, { openSheetOnMobile: true })
                            }
                            style={{ paddingLeft: `${laneX}px` }}
                            className={`relative z-10 w-full text-left py-3 pr-2 rounded-2xl flex items-start gap-3.5 group transition ${
                              isSelected
                                ? "bg-[#F7EFE0]/85 dark:bg-[#251F18]"
                                : "hover:bg-[#F7F2E8]/60 dark:hover:bg-[#1F1A15]"
                            }`}
                          >
                            {/* Clean Circle Node (No Candle Flame Icons) */}
                            <span
                              className={`mt-0.5 w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold transition ${
                                isDone
                                  ? "bg-[#605237] text-[#FAF7F2] border border-[#DFB164]"
                                  : isCurrent
                                  ? "bg-[#EFD091] text-[#1C1610] ring-4 ring-[#EFD091]/25 shadow-[0_0_16px_rgba(239,208,145,0.45)]"
                                  : "bg-[#FDFCFA] dark:bg-[#1E1A16] text-[#574F47] dark:text-[#C8BEB2] border border-[#CFC2AE] dark:border-[#494037] group-hover:border-[#B88435]"
                              }`}
                            >
                              {isDone ? (
                                <Check className="w-4 h-4 stroke-[2.6] text-[#EFD091]" />
                              ) : isCurrent ? (
                                <span
                                  aria-hidden="true"
                                  className="text-sm leading-none"
                                >
                                  ✦
                                </span>
                              ) : (
                                <span>{day.dayNumber}</span>
                              )}
                            </span>

                            {/* Full-Width Date Kicker, Serif Title & Scripture Reference */}
                            <span className="min-w-0 flex-1 pt-0.5">
                              <span
                                className={`block text-[10px] font-bold uppercase tracking-[0.14em] ${
                                  isCurrent || day.isToday
                                    ? "text-[#9A6B24] dark:text-[#EFD091]"
                                    : isDone
                                    ? "text-[#7A6848] dark:text-[#C5AD82]"
                                    : "text-[#8A7F73] dark:text-[#9A9086]"
                                }`}
                              >
                                {shortDate}
                                {day.isToday
                                  ? " · TODAY"
                                  : isDone
                                  ? " · COMPLETE"
                                  : isCurrent
                                  ? " · UP NEXT"
                                  : ""}
                              </span>
                              <span className="block font-serif text-[17px] sm:text-lg font-medium leading-snug text-[#1C1917] dark:text-[#F5EFE4] group-hover:text-[#8C5E1A] dark:group-hover:text-[#EFD091] transition">
                                {day.title}
                              </span>
                              <span className="block text-xs text-[#6B635B] dark:text-[#ABA196] mt-0.5">
                                {day.scriptureRef}
                              </span>
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Column: Sticky Daily Devotional & Study Sanctuary Card */}
        <section className="lg:col-span-7 lg:sticky lg:top-6 rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] shadow-md p-4 sm:p-6">
          {renderDevotionalBody(false)}
        </section>
      </div>

      {/* Mobile Slide-Up Devotional Sheet */}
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
