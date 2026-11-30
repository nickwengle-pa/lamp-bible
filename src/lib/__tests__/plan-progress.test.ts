import { describe, expect, it } from "vitest";
import {
  applyPlanOps,
  emptyPlanProgress,
  normalizePlanProgress,
  sanitizePlanOps,
} from "@/lib/plans/progress";
import { ADVENT_PLAN } from "@/lib/plans/registry";
import { buildAdventSchedule } from "@/lib/advent-data";

describe("reading plan progress", () => {
  it("reads the original Advent record shape (litCandles) without losing anything", () => {
    const legacy = {
      year: 2026,
      litCandles: ["hope", "bogus"],
      completedDays: ["w1-d1", "not-a-day"],
      reflections: { "w1-d1": "Light has come", "nope": "x" },
      updatedAt: "2026-11-29T12:00:00.000Z",
    };
    const p = normalizePlanProgress(legacy, ADVENT_PLAN, "2026");
    expect(p.markers).toEqual(["hope"]);
    expect(p.completedDays).toEqual(["w1-d1"]);
    expect(p.reflections).toEqual({ "w1-d1": "Light has come" });
    expect(p.libraryNotes).toEqual({});
  });

  it("applies per-item ops without touching other items", () => {
    const start = {
      ...emptyPlanProgress("advent", "2026"),
      completedDays: ["w1-d1"],
      markers: ["hope"],
      reflections: { "w1-d1": "keep me" },
    };
    const next = applyPlanOps(start, [
      { op: "setDayComplete", dayId: "w1-d2", completed: true },
      { op: "setMarker", markerId: "peace", on: true },
    ]);
    expect(next.completedDays.sort()).toEqual(["w1-d1", "w1-d2"]);
    expect(next.markers.sort()).toEqual(["hope", "peace"]);
    expect(next.reflections).toEqual({ "w1-d1": "keep me" });
  });

  it("an empty reflection removes it", () => {
    const start = { ...emptyPlanProgress("advent", "2026"), reflections: { "w1-d1": "x" } };
    const next = applyPlanOps(start, [{ op: "setReflection", dayId: "w1-d1", text: "  " }]);
    expect(next.reflections).toEqual({});
  });

  it("rejects ops for unknown days, markers and bad shapes", () => {
    const ops = sanitizePlanOps(
      [
        { op: "setDayComplete", dayId: "w9-d9", completed: true },
        { op: "setMarker", markerId: "evil", on: true },
        { op: "setReflection", dayId: "w1-d1", text: 5 },
        { op: "drop table" },
        { op: "setDayComplete", dayId: "w1-d3", completed: true },
      ],
      ADVENT_PLAN
    );
    expect(ops).toEqual([{ op: "setDayComplete", dayId: "w1-d3", completed: true }]);
  });

  it("caps reflection length", () => {
    const [op] = sanitizePlanOps(
      [{ op: "setReflection", dayId: "w1-d1", text: "a".repeat(5000) }],
      ADVENT_PLAN
    );
    expect(op.op === "setReflection" && op.text.length).toBe(4000);
  });
});

describe("Advent schedule", () => {
  const cases: [number, string, number][] = [
    [2026, "2026-11-29", 27],
    [2027, "2027-11-28", 28],
    [2028, "2028-12-03", 23],
    [2029, "2029-12-02", 24],
    [2033, "2033-11-27", 29],
  ];
  it.each(cases)("%i starts on the First Sunday of Advent", (year, firstIso, length) => {
    const s = buildAdventSchedule(year, new Date(year, 11, 1));
    expect(s[0].dateIso).toBe(firstIso);
    expect(s).toHaveLength(length);
    expect(s[s.length - 1].id).toBe("christ-day");
    expect(s[s.length - 1].dateIso).toBe(`${year}-12-25`);
  });

  it("keeps the Christmas Eve reading when Christmas is on a Monday (2028)", () => {
    const s = buildAdventSchedule(2028, new Date(2028, 11, 1));
    const eve = s.find((d) => d.dateIso === "2028-12-24")!;
    expect(eve.id).toBe("w4-eve");
    expect(eve.scriptureRef).toBe("Luke 2:1-7");
    expect(eve.isCandleLightingDay).toBe(true);
    expect(eve.candleId).toBe("love");
  });

  it("every scheduled day id is a known plan day", () => {
    for (const y of [2026, 2027, 2028, 2029, 2033]) {
      for (const d of buildAdventSchedule(y)) {
        expect(ADVENT_PLAN.dayIds).toContain(d.id);
      }
    }
  });
});
