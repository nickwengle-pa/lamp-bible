"use client";

import React, { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import {
  ADVENT_CANDLES,
  ADVENT_CANDLE_IDS,
  buildAdventSchedule,
  resolveActiveAdventYear,
  toLocalIsoDate,
} from "@/lib/advent-data";

interface AdventHomeCardProps {
  now: Date;
  onOpen: () => void;
}

/** Order the candles stand in on the drawing: four around, Christ candle center. */
const DRAWN_ORDER = ["hope", "peace", "christ", "joy", "love"] as const;

function WreathDrawing({ litCount }: { litCount: number }) {
  const lit = new Set(ADVENT_CANDLE_IDS.slice(0, litCount));
  const xs = [11, 21.5, 32, 42.5, 53];
  return (
    <svg
      viewBox="0 0 64 48"
      className="w-14 h-11 sm:w-16 sm:h-12 shrink-0"
      aria-hidden="true"
    >
      {DRAWN_ORDER.map((id, i) => {
        const isChrist = id === "christ";
        const height = isChrist ? 21 : 15;
        const top = 39 - height;
        const x = xs[i];
        const fill =
          id === "christ"
            ? "var(--advent-christ)"
            : id === "joy"
            ? "var(--advent-rose)"
            : "var(--advent-violet)";
        return (
          <g key={id}>
            <rect
              x={x - 2.6}
              y={top}
              width={5.2}
              height={height}
              rx={1}
              fill={fill}
              stroke={isChrist ? "var(--advent-christ-edge)" : "none"}
              strokeWidth={0.8}
            />
            <line
              x1={x}
              y1={top}
              x2={x}
              y2={top - 1.8}
              stroke="var(--advent-wick)"
              strokeWidth={0.9}
              strokeLinecap="round"
            />
            {lit.has(id) && (
              <path
                d={`M${x} ${top - 8.5} C${x + 2.4} ${top - 5.2} ${x + 2.2} ${top - 2.4} ${x} ${top - 1.6} C${x - 2.2} ${top - 2.4} ${x - 2.4} ${top - 5.2} ${x} ${top - 8.5} Z`}
                fill="var(--advent-flame)"
              />
            )}
          </g>
        );
      })}
      {/* Evergreen ring the candles stand in */}
      <ellipse
        cx={32}
        cy={40.5}
        rx={28}
        ry={5}
        fill="none"
        stroke="var(--advent-green)"
        strokeWidth={3.2}
      />
      <circle cx={6.5} cy={41.5} r={1.2} fill="var(--advent-berry)" />
      <circle cx={27} cy={45.6} r={1.2} fill="var(--advent-berry)" />
      <circle cx={47} cy={45.2} r={1.2} fill="var(--advent-berry)" />
      <circle cx={58.5} cy={39.2} r={1.2} fill="var(--advent-berry)" />
    </svg>
  );
}

export default function AdventHomeCard({ now, onOpen }: AdventHomeCardProps) {
  const view = useMemo(() => {
    const schedule = buildAdventSchedule(resolveActiveAdventYear(now), now);
    const todayIso = toLocalIsoDate(now);
    const first = schedule[0];
    const last = schedule[schedule.length - 1];
    const total = schedule.length;

    if (todayIso < first.dateIso) {
      const firstDate = new Date(`${first.dateIso}T12:00:00`);
      const label = firstDate.toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
      });
      return {
        litCount: 0,
        eyebrow: "Advent",
        title: `Advent begins ${label}`,
        meta: `${total} daily readings, with a candle each Sunday`,
      };
    }

    if (todayIso > last.dateIso) {
      return {
        litCount: 5,
        eyebrow: "Christmastide",
        title: "Look back on the Advent path",
        meta: `${total} readings, from Hope to Christmas Day`,
      };
    }

    const today = schedule.find((d) => d.dateIso === todayIso) ?? first;
    const candleIndex = Math.max(0, ADVENT_CANDLE_IDS.indexOf(today.candleId));
    const candle = ADVENT_CANDLES[candleIndex];
    const eyebrow = today.isChristmasDay
      ? "Christmas Day"
      : today.isChristmasEve
      ? "Advent · Christmas Eve"
      : `Advent · Week ${candle.weekNumber} · ${candle.theme}`;
    return {
      litCount: candleIndex + 1,
      eyebrow,
      title: today.title,
      meta: `${today.scriptureRef} · Day ${today.dayNumber} of ${total}${
        today.isCandleLightingDay && !today.isChristmasDay ? " · Candle day" : ""
      }`,
    };
  }, [now]);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open the Advent reading plan. ${view.eyebrow}: ${view.title}`}
      className="advent-home-card w-full text-left rounded-2xl px-3.5 py-3 sm:px-4 bg-[#F6F2F6] dark:bg-[#211C23] border border-[#E2D8E3] dark:border-[#3A3040] hover:border-[#BFA9C6] dark:hover:border-[#6B5677] active:scale-[0.99] transition flex items-center gap-3 sm:gap-4"
    >
      <WreathDrawing litCount={view.litCount} />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#6E4F80] dark:text-[#C7AED6]">
          {view.eyebrow}
        </p>
        <p className="font-serif text-[15px] sm:text-base font-semibold text-[#1C1917] dark:text-[#F5F0E8] leading-snug mt-0.5 line-clamp-2">
          {view.title}
        </p>
        <p className="text-[11px] sm:text-xs text-[#6B635B] dark:text-[#A39A90] mt-0.5">
          {view.meta}
        </p>
      </div>
      <ChevronRight className="w-4 h-4 text-[#8C7A92] dark:text-[#9C8AA4] shrink-0" />
    </button>
  );
}
