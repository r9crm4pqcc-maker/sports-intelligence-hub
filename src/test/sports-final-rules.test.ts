import { describe, it, expect } from "vitest";
import { jerseyAlchemy, sevenDayInjuryCount, soccerMirrorWarning, collegeUsageRead, parsePositionInjuries } from "@/lib/sports-final-rules";
import { runVotes, type VoteInput } from "@/lib/vote-decode";
import { runCascade } from "@/lib/sports-cascade";
import { scanFutures } from "@/lib/sports-futures";

const input: VoteInput = { year: 2026, month: 12, day: 12, league: "NFL", home: { name: "Home", founded: [1967, 5, 24], people: [] }, away: { name: "Away", founded: [1967, 5, 24], people: [] } };

describe("FINAL UPDATE rules", () => {
  it.each([[12, 11], [23, 22], [34, 33]])("maps jersey %i to adjacent master %i", (jersey, code) => expect(jerseyAlchemy(jersey)).toBe(code));
  it("keeps normal jerseys and rejects invalid inputs", () => {
    expect(jerseyAlchemy(19)).toBe(1);
    expect(jerseyAlchemy("unknown")).toBeNull();
    expect(jerseyAlchemy(20)).toBe(11);
  });
  const injuries = [{ name: "A", position: "OT", status: "Out" }, { name: "B", position: "CB", status: "Out" }, { name: "C", position: "QB", status: "Out" }, { name: "D", position: "S", status: "Doubtful" }];
  it("counts only OL/DB actually Out on a 7 day and deduplicates", () => {
    expect(sevenDayInjuryCount(7, [...injuries, injuries[0]!])).toBe(2);
    expect(sevenDayInjuryCount(9, injuries)).toBe(0);
  });
  it("the user positional fade names the opponent with 2 OL/DB out", () => {
    const vote = runVotes(input);
    expect(vote.universalDay.reduced).toBe(7);
    const read = runCascade(vote, { homeName: "Home", awayName: "Away", injuries: { home: injuries, away: [] } });
    expect(read.decider).toBe("injury");
    expect(read.pick).toBe("away");
  });
  it("does not turn doubtful or unpositioned injuries into the filter", () => {
    expect(sevenDayInjuryCount(7, [{ name: "A", position: "", status: "Out" }, { name: "B", position: "OL", status: "Doubtful" }])).toBe(0);
    expect(parsePositionInjuries({ injuries: [{ displayName: "Team", injuries: [{ status: "Out", athlete: { displayName: "A", position: { abbreviation: "CB" } } }] }] }).Team?.[0]?.position).toBe("CB");
  });
  it("flags soccer mirror matchups without changing the two-way pick", () => {
    const vote = runVotes(input);
    expect(soccerMirrorWarning("MLS", vote)).toBe(true);
    expect(soccerMirrorWarning("NFL", vote)).toBe(false);
  });
  it("never pretends roster order is a college usage ranking", () => {
    expect(collegeUsageRead([], [], 7).fit).toBeNull();
    const people = [{ side: "home" as const, role: "player", name: "A", lp: { compound: 1, reduced: 1 } }, { side: "home" as const, role: "player", name: "B", lp: { compound: 1, reduced: 1 } }];
    expect(collegeUsageRead(people, ["A", "B"], 7).fit).toBe(2);
    expect(collegeUsageRead(people, ["A", "C"], 7).fit).toBeNull();
  });
  it("does not scan futures without an actual valid championship date", () => {
    expect(scanFutures([], "NFL", "")).toEqual([]);
    expect(scanFutures([], "NFL", "2027-02-31")).toEqual([]);
  });
});

import { dayRoot, calendarMirror, luckyOnDay } from "@/lib/sports-final-rules";
import { REPORTED_CODES, activeReportedCodes } from "@/lib/sports-baseline-codes";

describe("day-mirror and lucky-day rules", () => {
  it("reduces the 13th to 4 and keeps master days", () => {
    expect(dayRoot(13)).toBe(4);
    expect(dayRoot(22)).toBe(22);
    expect(dayRoot(20)).toBe(11);
  });
  it("scores jersey 13 on the 13th above a jersey that only reduces to it", () => {
    expect(calendarMirror(13, 13)).toBe(2);
    expect(calendarMirror(85, 13)).toBe(1);
    expect(calendarMirror(10, 13)).toBe(0);
    expect(calendarMirror(undefined, 13)).toBe(0);
  });
  it("names only people whose lucky number is the calendar day", () => {
    const people = [{ side: "home" as const, role: "coach", name: "A", lucky: 13 }, { side: "home" as const, role: "coach", name: "B", lucky: 4 }];
    expect(luckyOnDay(people, 13)).toEqual(["A"]);
    expect(luckyOnDay(people, null)).toEqual([]);
  });
  it("holds all 144 listed codes and shows them for NFL only without changing the pick", () => {
    expect(REPORTED_CODES.map((c) => c.id)).toEqual(Array.from({ length: 144 }, (_, i) => i + 1));
    const vote = runVotes(input);
    const before = runCascade(vote, { homeName: "Home", awayName: "Away" }).pick;
    expect(activeReportedCodes({ ...vote }, "home", "NBA")).toEqual([]);
    activeReportedCodes(vote, "home", "NFL");
    expect(runCascade(vote, { homeName: "Home", awayName: "Away" }).pick).toBe(before);
  });
});
