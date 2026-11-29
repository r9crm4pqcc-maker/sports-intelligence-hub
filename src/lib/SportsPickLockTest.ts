import { describe, expect, it } from "vitest";
import { gradeLockedPick, lockPick, summarizeLocks } from "./sports-pick-lock";

const base = { id: "g1", league: "NBA", kickoffIso: "2026-11-30T20:00:00Z", pick: "home" as const, weightsVersion: "v1" };

describe("pick lock", () => {
  it("locks a pick before kickoff", () => {
    const lock = lockPick(base, "2026-11-30T19:00:00Z");
    expect(lock.graded).toBe(false);
    expect(lock.lockedAtIso).toBe("2026-11-30T19:00:00Z");
  });
  it("refuses a pick at or after kickoff", () => {
    expect(() => lockPick(base, "2026-11-30T20:00:00Z")).toThrow(/Kickoff has passed/);
    expect(() => lockPick(base, "2026-11-30T21:00:00Z")).toThrow(/Kickoff has passed/);
  });
  it("refuses invalid times", () => {
    expect(() => lockPick({ ...base, kickoffIso: "nope" }, "2026-11-30T19:00:00Z")).toThrow(/Invalid kickoff/);
  });
  it("grades correct and incorrect picks against the final winner", () => {
    const lock = lockPick(base, "2026-11-30T19:00:00Z");
    expect(gradeLockedPick(lock, "home").correct).toBe(true);
    expect(gradeLockedPick(lock, "away").correct).toBe(false);
  });
  it("leaves draws and unfinished games ungraded", () => {
    const lock = lockPick(base, "2026-11-30T19:00:00Z");
    expect(gradeLockedPick(lock, "draw").graded).toBe(false);
    expect(gradeLockedPick(lock, null).graded).toBe(false);
  });
  it("summarizes only graded locks", () => {
    const a = gradeLockedPick(lockPick(base, "2026-11-30T19:00:00Z"), "home");
    const b = gradeLockedPick(lockPick({ ...base, id: "g2" }, "2026-11-30T19:00:00Z"), "away");
    const c = lockPick({ ...base, id: "g3" }, "2026-11-30T19:00:00Z");
    const s = summarizeLocks([a, b, c]);
    expect(s.total).toBe(2);
    expect(s.hits).toBe(1);
    expect(s.skipped).toBe(1);
  });
});
