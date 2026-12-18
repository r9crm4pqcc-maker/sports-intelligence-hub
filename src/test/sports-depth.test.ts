import { describe, expect, it } from "vitest";
import { solarClock, solarClosing } from "@/lib/sports-solar";
import { runVotes, type VoteInput } from "@/lib/vote-decode";
import { gameCodes, runCascade } from "@/lib/sports-cascade";
import { buildSportsInput } from "@/lib/sports-matchup";
import { getBuiltInSportsCatalogSnapshot } from "@/lib/sports-catalog";
import { parseTDGame, parseTouchdowns, samePlayer, touchdownDepth, type TDGame } from "@/lib/touchdown-depth";
import { scanFutures } from "@/lib/sports-futures";
const input: VoteInput = { year: 2026, month: 12, day: 13, league: "NFL", home: { name: "Home", founded: [1967, 5, 24], people: [{ name: "Coach", role: "coach", dob: "1963-12-23" }] }, away: { name: "Away", founded: [1967, 5, 24], people: [] } };
describe("Custom lucky numbers", () => {
 it("uses supplied team and coach numbers without rewriting birthdays", () => {
  const v = runVotes({ ...input, home: { ...input.home, customLuckyNumber: 13, people: [{ ...input.home.people[0]!, customLuckyNumber: 13 }] } });
  expect(v.entities.find(e => e.role === "Team" && e.side === "home")?.lucky).toBe(13);
  expect(v.entities.find(e => e.role === "coach")?.lucky).toBe(13);
  expect(v.entities.find(e => e.role === "coach")?.date).toBe("12/23/1963");
 });
 it("preserves a higher-tier pick when the opposing team gets a lucky mirror", () => {
  const base = runVotes(input); const c = runCascade(base, { homeName: "Home", awayName: "Away" });
  const side = c.pick === "home" ? "away" : "home";
  const read = runVotes({ ...input, [side]: { ...input[side], customLuckyNumber: 13 } });
  expect(runCascade(read, { homeName: "Home", awayName: "Away" }).steps.find(s => s.tier === "seasoning")?.detail).toContain("Lucky number 13");
  if (c.decider !== "seasoning" && c.decider !== "home") expect(runCascade(read, { homeName: "Home", awayName: "Away" }).pick).toBe(c.pick);
  else expect(read.votes).toEqual(base.votes);
 });
 it("passes catalog custom numbers through the actual game builder", () => {
  const records = getBuiltInSportsCatalogSnapshot().map(r => r.name === "Indianapolis Colts" ? { ...r, customLuckyNumber: 13 } : r);
  const game = { id: "check", league: "NFL", homeTeam: "Indianapolis Colts", awayTeam: "Las Vegas Raiders", homeAbbr: "IND", awayAbbr: "LV", startTime: "2026-12-13T18:00:00Z", venue: "Lucas Oil Stadium", status: "pre", odds: {} } as any;
  const built = buildSportsInput(game, 2026, 12, 13, "NFL", records);
  expect(built.home.customLuckyNumber).toBe(13);
  const withVenue = records.map(r => r.kind === "stadium" && r.name === "Lucas Oil Stadium" ? { ...r, venueLongitude: -86.1639, regulationMinutes: 180 } : r);
  const solarInput = buildSportsInput(game, 2026, 12, 13, "NFL", withVenue);
  expect(solarInput.solarTiming?.longitude).toBe(-86.1639);
  expect(runVotes(solarInput).solarTiming?.regulationMinutes).toBe(180);
 });
 it("uses future lucky matches only after the existing title factors", () => {
  const records = getBuiltInSportsCatalogSnapshot().filter(r => r.kind === "team" && r.competition === "NFL");
  const withCustom = records.map(r => ({ ...r, customLuckyNumber: 13 }));
  const before = scanFutures(records, "NFL", "2026-12-13"), after = scanFutures(withCustom, "NFL", "2026-12-13");
  expect(after.every(r => r.luckyMatches === 1)).toBe(true);
  expect(after.map(r => r.fade)).toEqual(before.map(r => r.fade));
 });
});
describe("Solar clock", () => {
 it("uses longitude and the Sun rather than a timezone offset", () => {
  const t = "2026-03-20T12:00:00Z";
  expect(solarClock(t, 0)).toBeCloseTo(11.877, 1);
  expect(solarClock(t, -90)).toBeCloseTo(5.877, 1);
 });
 it("keeps fractional kickoff minutes and locks scheduled close to duration", () => {
  const s = solarClosing({ startTime: "2026-12-13T18:35:00Z", longitude: -86.1639, regulationMinutes: 180 });
  expect(s).not.toBeNull(); expect(s!.close - s!.kickoff).toBeCloseTo(3, 2); expect(s!.label).toContain("solar");
 });
 it("handles midnight and rejects missing or invalid settings", () => {
  expect(solarClock("bad", 0)).toBeNull(); expect(solarClock("2026-12-13T18:00:00Z", 181)).toBeNull();
  expect(solarClosing({ startTime: "2026-12-13T18:00:00Z", longitude: 0 })).toBeNull();
  expect(solarClosing({ startTime: "2026-12-13T23:00:00Z", longitude: 0, regulationMinutes: 180 })?.hour).toBe(2);
 });
 it("uses solar windows for pattern codes and shows the estimated fallback honestly", () => {
  const v = runVotes({ ...input, solarTiming: { startTime: "2026-12-13T18:00:00Z", longitude: -90, regulationMinutes: 180 } });
  expect(gameCodes(v, 18).home.some(c => c.includes("window:12 PM"))).toBe(true);
  expect(runCascade(v, { homeName: "Home", awayName: "Away" }).steps.find(s => s.tier === "closing")?.detail).toContain("solar");
  expect(runCascade(runVotes(input), { homeName: "Home", awayName: "Away", kickoffHour: 13 }).steps.find(s => s.tier === "closing")?.detail).toContain("wall-clock estimate");
 });
});
const score = (id: string, name: string, yards: number, type = "Rushing Touchdown") => ({ id, text: `${name} ${yards} Yd ${type === "Rushing Touchdown" ? "Rush" : "pass from QB"} (Kick)`, type: { text: type }, scoringType: { name: "touchdown" }, team: { id: "1" } });
const raw = { header: { competitions: [{ status: { type: { completed: true } }, competitors: [{ id: "1" }, { id: "2" }] }] }, scoringPlays: [score("td1", "Runner Name", 4), score("td2", "Receiver Name", 13, "Passing Touchdown"), score("td2", "Receiver Name", 13, "Passing Touchdown"), score("pick", "Defender", 40, "Interception Return Touchdown")], drives: { previous: [{ team: { id: "1" }, plays: [{ id: "p1", text: "R.Name up the middle for 4 yards", start: { down: 1, yardsToEndzone: 4 } }, { id: "p2", text: "QB pass short right to Receiver.Name for 13 yards", start: { down: 1, yardsToEndzone: 13 } }, { id: "p3", text: "R.Name up the middle for 4 yards (No Play)", start: { down: 1, yardsToEndzone: 4 } }] }] } };
describe("Touchdown evidence", () => {
 it("counts only offensive runners and receivers, excludes passer and return TDs, deduplicates", () => {
  expect(parseTouchdowns(raw)).toEqual([{ name: "Runner Name", yards: 4, teamId: "1" }, { name: "Receiver Name", yards: 13, teamId: "1" }]);
 });
 it("accepts only final games and identifies red-zone opportunities without no-plays", () => {
  expect(parseTDGame({ ...raw, header: {} }, "g", "2026-12-01T18:00Z")).toBeNull();
  expect(parseTDGame(raw, "g", "2026-12-01T18:00Z")?.opportunities).toHaveLength(2);
 });
 it("does not guess ambiguous initial-and-surname identities", () => {
  expect(samePlayer("J.Williams", "Javonte Williams", ["Javonte Williams", "James Williams"])).toBe(false);
  expect(samePlayer("J.Williams", "Javonte Williams", ["Javonte Williams"])).toBe(true);
 });
 it("excludes current/future games and records exact observed distance brackets", () => {
  const g = parseTDGame(raw, "g", "2026-12-01T18:00Z")!;
  const d = touchdownDepth([g, { ...g, id: "today", date: "2026-12-13T18:00Z" }], "Runner Name", "1", ["Runner Name", "Receiver Name"], "2026-12-13T18:00Z");
  expect(d.games).toBe(1); expect(d.touchdowns).toBe(1); expect(d.bands["1–5 yd"]).toBe(1); expect(d.bands["11–20 yd"]).toBe(0); expect(d.modelAny).toBeNull();
 });
 it("separates multi-TD games and Poisson illustration from observed scoring frequency", () => {
  const base = parseTDGame(raw, "g", "2026-12-01T18:00Z")!;
  const games: TDGame[] = Array.from({ length: 6 }, (_, i) => ({ ...base, id: String(i), touchdowns: i === 0 ? [base.touchdowns[0]!, base.touchdowns[0]!] : [] }));
  const d = touchdownDepth(games, "Runner Name", "1", ["Runner Name"], "2026-12-13T18:00Z");
  expect(d.scoredGames).toBe(1); expect(d.multiGames).toBe(1); expect(d.modelAny).toBeCloseTo(1 - Math.exp(-2 / 6)); expect(d.modelMulti).toBeCloseTo(1 - Math.exp(-2 / 6) * (1 + 2 / 6));
 });
 it("leaves missing play-by-play and no-history probabilities unknown", () => {
  const d = touchdownDepth([], "Runner", "1", ["Runner"], "2026-12-13T18:00Z", 1);
  expect(d.redZone).toBeNull(); expect(d.modelAny).toBeNull(); expect(d.unavailable).toBe(1);
 });
});
