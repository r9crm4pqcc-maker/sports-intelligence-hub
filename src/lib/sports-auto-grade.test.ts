import { describe, expect, it } from "vitest";
import { finalWinnerFromEvent, gradeLocksWithScoreboard, scoreboardRequestsFor, scoreboardUrl, type EspnEvent } from "./sports-auto-grade";
import { gradeLockedPick, lockPick } from "./sports-pick-lock";

const final = (id: string, homeWon: boolean | null, hs = 110, as = 100): EspnEvent => ({
  id,
  status: { type: { completed: true } },
  competitions: [{ competitors: [
    { homeAway: "home", winner: homeWon === true, score: hs },
    { homeAway: "away", winner: homeWon === false, score: as },
  ] }],
});
const live: EspnEvent = { id: "L", status: { type: { completed: false } }, competitions: [{ competitors: [
  { homeAway: "home", score: 50 }, { homeAway: "away", score: 48 }] }] };

describe("ESPN final winner", () => {
  it("reads the home and away winner from a final event", () => {
    expect(finalWinnerFromEvent(final("1", true))).toBe("home");
    expect(finalWinnerFromEvent(final("2", false))).toBe("away");
  });
  it("returns null for a game still in progress", () => {
    expect(finalWinnerFromEvent(live)).toBeNull();
  });
  it("calls a final with equal scores and no winner flag a draw", () => {
    expect(finalWinnerFromEvent(final("3", null, 2, 2))).toBe("draw");
  });
  it("returns null when a final has no winner and unequal scores", () => {
    expect(finalWinnerFromEvent(final("4", null, 3, 2))).toBeNull();
  });
});

describe("grading locks against the scoreboard", () => {
  const lock = (id: string, pick: "home" | "away") =>
    lockPick({ id, league: "NBA", kickoffIso: "2026-11-30T20:00:00Z", pick, weightsVersion: "v1" }, "2026-11-30T19:00:00Z");

  it("grades final games and leaves the rest ungraded", () => {
    const graded = gradeLocksWithScoreboard(
      [lock("1", "home"), lock("2", "home"), lock("3", "away")],
      [final("1", true), final("2", false), live],
    );
    expect(graded[0]!.correct).toBe(true);
    expect(graded[1]!.correct).toBe(false);
    expect(graded[2]!.graded).toBe(false);
  });
  it("leaves a lock ungraded when its event is missing from the feed", () => {
    const [out] = gradeLocksWithScoreboard([lock("9", "home")], [final("1", true)]);
    expect(out!.graded).toBe(false);
  });
  it("builds the ESPN scoreboard URL for a date", () => {
    expect(scoreboardUrl("basketball/nba", "20261130")).toBe(
      "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=20261130&limit=1000",
    );
  });
});

describe("scoreboard requests", () => {
  const open = (id: string, league: string, kickoffIso: string) =>
    lockPick({ id, league, kickoffIso, pick: "home", weightsVersion: "v1" }, "2026-11-01T00:00:00Z");
  it("asks for the kickoff day and the day before, once per league", () => {
    const urls = scoreboardRequestsFor(
      [open("1", "NBA", "2026-11-30T02:00:00Z"), open("2", "NBA", "2026-11-30T23:00:00Z")],
      () => "basketball/nba",
    );
    expect(urls).toEqual([
      scoreboardUrl("basketball/nba", "20261129"),
      scoreboardUrl("basketball/nba", "20261130"),
    ]);
  });
  it("skips graded locks and leagues with no ESPN path", () => {
    const graded = gradeLockedPick(open("3", "NBA", "2026-11-30T02:00:00Z"), "home");
    expect(scoreboardRequestsFor([graded], () => "basketball/nba")).toEqual([]);
    expect(scoreboardRequestsFor([open("4", "Mystery", "2026-11-30T02:00:00Z")], () => "")).toEqual([]);
  });
});
