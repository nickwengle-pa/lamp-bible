"use client";

import React, { useMemo } from "react";
import { ChevronRight, Flame, Mountain } from "lucide-react";
import {
  buildAdventSchedule,
  isAdventSeason,
  resolveActiveAdventYear,
} from "@/lib/advent-data";
import { PLAN_DEFINITIONS, RESILIENCE_PLAN } from "@/lib/plans/registry";
import { usePlanProgress } from "@/lib/plans/usePlanProgress";
import { useLocalClock } from "@/lib/useLocalClock";
import {
  RESILIENCE_LENGTH,
  RESILIENCE_START_FIELD,
  resiliencePlanDayRaw,
} from "@/lib/resilience-data";
import HairlineFigure from "./HairlineFigure";
import lamplight from "@/lib/hairline/lamplight.js";

interface PlansViewProps {
  onOpenPlan: (planId: string) => void;
}

/** Hub for every day-by-day reading plan. Advent is the first; more plug in here. */
export default function PlansView({ onOpenPlan }: PlansViewProps) {
  const now = useLocalClock();

  const adventInfo = useMemo(() => {
    if (!now) return null;
    const year = resolveActiveAdventYear(now);
    const schedule = buildAdventSchedule(year, now);
    const first = schedule[0];
    const last = schedule[schedule.length - 1];
    const today = schedule.find((d) => d.isToday);
    return {
      year,
      inSeason: isAdventSeason(now),
      range: `${first.dateLabel} – ${last.dateLabel}`,
      status: today
        ? `Day ${today.dayNumber} of ${schedule.length} today`
        : now < new Date(year, 10, 1)
          ? `Begins ${first.dateLabel}`
          : `${schedule.length} days`,
    };
  }, [now]);

  const resilience = usePlanProgress(RESILIENCE_PLAN.id, "main");
  const resilienceStatus = useMemo(() => {
    if (resilience.status !== "ready" || !now) return `${RESILIENCE_LENGTH} days · start any day`;
    const p = resilience.progress;
    const raw = resiliencePlanDayRaw(p.fields[RESILIENCE_START_FIELD], now);
    const done = p.completedDays.length;
    if (raw === null) return `${RESILIENCE_LENGTH} days · start any day`;
    if (raw > RESILIENCE_LENGTH) return `Finished · ${done} of ${RESILIENCE_LENGTH} days complete`;
    return `Day ${raw} of ${RESILIENCE_LENGTH} today · ${done} complete`;
  }, [resilience.status, resilience.progress, now]);

  const plans = Object.values(PLAN_DEFINITIONS);

  return (
    <div className="max-w-3xl mx-auto pb-16 space-y-4">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1C1917] dark:text-[#FAF7F2]">
          Reading plans
        </h1>
        <p className="text-sm text-[#6B635B] dark:text-[#B5ABA0] mt-1">
          Walk a plan one day at a time. Your progress and journal sync across your devices.
        </p>
      </div>

      <HairlineFigure
        figure={lamplight}
        play
        surface="page"
        crop={[88, 246]}
        className="max-w-xl mx-auto"
      />

      <ul className="space-y-3">
        {plans.map((plan) => {
          const isAdvent = plan.id === "advent";
          return (
            <li key={plan.id}>
              <button
                type="button"
                onClick={() => onOpenPlan(plan.id)}
                className={`w-full text-left rounded-2xl p-4 shadow-sm hover:shadow-md active:scale-[0.99] transition flex items-center justify-between gap-3 ${
                  isAdvent
                    ? "bg-gradient-to-r from-[#1A1326] via-[#2A1B33] to-[#2B1D12] border border-[#C4B5FD]/35 hover:border-[#F2CA7E]/70 text-[#FAF7F2]"
                    : "bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2C2620] hover:border-[#B88435]/60 text-[#1C1917] dark:text-[#FAF7F2]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isAdvent ? (
                    <div className="h-11 w-11 rounded-xl bg-white/10 border border-[#F7D58A]/35 text-[#FDE68A] flex items-center justify-center shrink-0">
                      <Flame className="w-5 h-5 fill-[#F59E0B] text-[#FDE68A]" />
                    </div>
                  ) : (
                    <div className="h-11 w-11 rounded-xl bg-[#EFE7D8] dark:bg-[#2A241E] text-[#9A6B24] dark:text-[#DFB164] flex items-center justify-center shrink-0">
                      <Mountain className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-base sm:text-lg font-semibold">
                        {plan.title}
                      </span>
                      {isAdvent && adventInfo?.inSeason && (
                        <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/25 border border-[#FDE68A]/45 text-[#FDE68A] text-[11px] font-medium">
                          In season
                        </span>
                      )}
                    </div>
                    <p className={`text-xs sm:text-sm mt-0.5 ${isAdvent ? "text-[#DFD5EB]/85" : "text-[#6B635B] dark:text-[#B5ABA0]"}`}>
                      {plan.description}
                    </p>
                    {plan.id === RESILIENCE_PLAN.id && (
                      <p className="text-[11px] sm:text-xs text-[#9A6B24] dark:text-[#DFB164] mt-1">
                        {resilienceStatus}
                      </p>
                    )}
                    {isAdvent && adventInfo && (
                      <p className="text-[11px] sm:text-xs text-[#F2CA7E] mt-1">
                        Advent {adventInfo.year} · {adventInfo.range} · {adventInfo.status}
                      </p>
                    )}
                  </div>
                </div>
                <ChevronRight className={`w-5 h-5 shrink-0 ${isAdvent ? "text-[#FDE68A]" : "text-[#9A6B24] dark:text-[#DFB164]"}`} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
