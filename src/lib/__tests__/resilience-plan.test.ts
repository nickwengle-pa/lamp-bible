import { describe, expect, it } from "vitest";
import {
  applyPlanOps,
  emptyPlanProgress,
  normalizePlanProgress,
  sanitizePlanOps,
} from "@/lib/plans/progress";
import { ADVENT_PLAN, RESILIENCE_PLAN, getPlanDefinition } from "@/lib/plans/registry";
import {
  RESILIENCE_DAYS,
  RESILIENCE_MARKER_IDS,
  cleanResilienceField,
  resiliencePlanDayRaw,
} from "@/lib/resilience-data";

describe("Resilience Reset plan", () => {
  it("has the 31 days from the original app", () => {
    expect(RESILIENCE_DAYS).toHaveLength(31);
    expect(RESILIENCE_DAYS.map((d) => d.day)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(RESILIENCE_DAYS.map((d) => d.proverb)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(RESILIENCE_DAYS[0]).toMatchObject({ psalm: 1, challenge: "Fast from food for the entire day." });
    expect(RESILIENCE_DAYS[30]).toMatchObject({ psalm: 150, sharePage: true });
    expect(RESILIENCE_MARKER_IDS).toHaveLength(31 * 4);
    expect(getPlanDefinition("resilience-reset")).toBe(RESILIENCE_PLAN);
  });

  it("accepts only known fields with sensible values", () => {
    expect(cleanResilienceField("start", "2026-11-30")).toBe("2026-11-30");
    expect(cleanResilienceField("start", "next tuesday")).toBeNull();
    expect(cleanResilienceField("d5-pray", "Mom")).toBe("Mom");
    expect(cleanResilienceField("d5-pray", "")).toBe("");
    expect(cleanResilienceField("d5-challenge", "12")).toBe("12");
    expect(cleanResilienceField("d5-challenge", "40")).toBeNull();
    expect(cleanResilienceField("d32-pray", "x")).toBeNull();
    expect(cleanResilienceField("evil", "x")).toBeNull();
  });

  it("sanitizes field ops and lets an empty value clear a field", () => {
    const ops = sanitizePlanOps(
      [
        { op: "setField", key: "d1-thanks", value: "  sunshine  " },
        { op: "setField", key: "d1-pray", value: "" },
        { op: "setField", key: "hack", value: "x" },
        { op: "setMarker", markerId: "d1-read", on: true },
        { op: "resetAll" },
      ],
      RESILIENCE_PLAN
    );
    expect(ops).toEqual([
      { op: "setField", key: "d1-thanks", value: "sunshine" },
      { op: "setField", key: "d1-pray", value: "" },
      { op: "setMarker", markerId: "d1-read", on: true },
      { op: "resetAll" },
    ]);
  });

  it("Advent accepts no fields", () => {
    expect(sanitizePlanOps([{ op: "setField", key: "start", value: "2026-11-30" }], ADVENT_PLAN)).toEqual([]);
  });

  it("applies fields and reset", () => {
    let p = emptyPlanProgress("resilience-reset", "main");
    p = applyPlanOps(p, [
      { op: "setField", key: "start", value: "2026-11-30" },
      { op: "setField", key: "d1-pray", value: "Dad" },
      { op: "setMarker", markerId: "d1-pray", on: true },
      { op: "setReflection", dayId: "d1", text: "Good day" },
    ]);
    expect(p.fields).toEqual({ start: "2026-11-30", "d1-pray": "Dad" });
    p = applyPlanOps(p, [{ op: "setField", key: "d1-pray", value: "" }]);
    expect(p.fields).toEqual({ start: "2026-11-30" });
    p = applyPlanOps(p, [{ op: "resetAll" }]);
    expect(p).toMatchObject({ fields: {}, markers: [], reflections: {}, completedDays: [] });
  });

  it("drops bad stored fields when reading", () => {
    const p = normalizePlanProgress(
      { fields: { start: "2026-11-30", "d2-challenge": "99", nope: "x" } },
      RESILIENCE_PLAN,
      "main"
    );
    expect(p.fields).toEqual({ start: "2026-11-30" });
  });

  it("counts plan days from the local start date", () => {
    expect(resiliencePlanDayRaw(undefined, new Date(2026, 10, 30))).toBeNull();
    expect(resiliencePlanDayRaw("2026-11-30", new Date(2026, 10, 30, 23, 30))).toBe(1);
    expect(resiliencePlanDayRaw("2026-11-30", new Date(2026, 11, 1, 0, 5))).toBe(2);
    expect(resiliencePlanDayRaw("2026-11-30", new Date(2026, 11, 31))).toBe(32);
  });
});
