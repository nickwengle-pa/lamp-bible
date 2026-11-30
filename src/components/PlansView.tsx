"use client";

import React, { useMemo } from "react";
import { ChevronRight, Flame } from "lucide-react";
import {
  buildAdventSchedule,
  isAdventSeason,
  resolveActiveAdventYear,
} from "@/lib/advent-data";
import { PLAN_DEFINITIONS } from "@/lib/plans/registry";
import { useLocalClock } from "@/lib/useLocalClock";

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

  const plans = Object.values(PLAN_DEFINITIONS);

  return (
    <div className="max-w-3xl mx-auto pb-16 space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9A6B24] dark:text-[#DFB164]">
          Reading Plans
        </p>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] dark:text-[#FAF7F2]">
          Walk a plan, one day at a time
        </h1>
        <p className="text-sm text-[#6B635B] dark:text-[#B5ABA0] mt-1">
          Your progress and journal sync across your devices.
        </p>
      </div>

      <ul className="space-y-3">
        {plans.map((plan) => {
          const isAdvent = plan.id === "advent";
          return (
            <li key={plan.id}>
              <button
                type="button"
                onClick={() => onOpenPlan(plan.id)}
                className="w-full text-left rounded-2xl p-4 bg-gradient-to-r from-[#1A1326] via-[#2A1B33] to-[#2B1D12] border border-[#C4B5FD]/35 hover:border-[#F2CA7E]/70 text-[#FAF7F2] shadow-sm hover:shadow-md active:scale-[0.99] transition flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-11 w-11 rounded-xl bg-white/10 border border-[#F7D58A]/35 text-[#FDE68A] flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5 fill-[#F59E0B] text-[#FDE68A]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-base sm:text-lg font-semibold">
                        {plan.title}
                      </span>
                      {isAdvent && adventInfo?.inSeason && (
                        <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/25 border border-[#FDE68A]/45 text-[#FDE68A] text-[10px] font-bold uppercase tracking-wider">
                          In season
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#DFD5EB]/85 mt-0.5">
                      {plan.description}
                    </p>
                    {isAdvent && adventInfo && (
                      <p className="text-[11px] sm:text-xs text-[#F2CA7E] mt-1">
                        Advent {adventInfo.year} · {adventInfo.range} · {adventInfo.status}
                      </p>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#FDE68A] shrink-0" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
