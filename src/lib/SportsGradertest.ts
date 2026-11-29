// Run with: bunx vitest run src/lib/sports-grader.test.ts
import { describe, expect, it } from "vitest";
import { gradeWinner, wilsonInterval } from "./sports-grader";

describe("winner grading", () => {
  const rows = [
    { id: "1", league: "NBA", date: "2026-11-07", pick: "away", actual: "away" },
    { id: "2", league: "NBA", date: "2026-11-07", pick: "home", actual: "away" },
    { id: "3", league: "NHL", date: "2026-11-07", pick: "home", actual: "home" },
    { id: "4", league: "NHL", date: "2026-11-07", pick: "home", actual: null },
    { id: "5", league: "NHL", date: "2026-11-07", pick: undefined, actual: "home" },
  ] as const;

  it("counts hits and skips games without a final result or a pick", () => {
    const summary = gradeWinner([...rows]);
    expect(summary.hits).toBe(2);
    expect(summary.total).toBe(3);
    expect(summary.skipped).toBe(2);
    expect(summary.byLeague.find(l => l.league === "NBA")?.hits).toBe(1);
    expect(summary.byLeague.find(l => l.league === "NHL")?.total).toBe(1);
  });

  it("never counts a draw as a miss", () => {
    const summary = gradeWinner([{ id: "d", league: "NHL", date: "2026-11-07", pick: "home", actual: "draw" }]);
    expect(summary.total).toBe(0);
    expect(summary.skipped).toBe(1);
  });

  it("computes a Wilson interval", () => {
    expect(wilsonInterval(0, 0)).toEqual({ low: 0, high: 0 });
    const ci = wilsonInterval(50, 100);
    expect(ci.low).toBeGreaterThan(0.39);
    expect(ci.low).toBeLessThan(0.42);
    expect(ci.high).toBeGreaterThan(0.58);
    expect(ci.high).toBeLessThan(0.61);
  });
});
