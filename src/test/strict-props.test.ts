import { describe, expect, it } from "vitest";
import { numberFamily, strictBoard, strictPropRead, STRICT_BOARD_CAP } from "@/lib/strict-props";
import type { TDDepth } from "@/lib/touchdown-depth";

const depth = (touchdowns: number, redZone: number, games = 6): TDDepth => ({ games, touchdowns, scoredGames: Math.min(touchdowns, games), multiGames: 0, bands: {}, redZone, redZoneTeam: 30, redZoneGames: games, modelAny: null, modelMulti: null, sources: [], unavailable: 0 });
const game: [number, number, number] = [2026, 12, 20];

describe("strict player board", () => {
  it("puts every number in one of three families", () => {
    expect([3, 6, 9, 33].map(numberFamily)).toEqual(["3-6-9", "3-6-9", "3-6-9", "3-6-9"]);
    expect([1, 5, 7].map(numberFamily)).toEqual(["1-5-7", "1-5-7", "1-5-7"]);
    expect([2, 4, 8, 11, 20, 22].every(n => numberFamily(n) === "2-4-8-11-22")).toBe(true);
  });
  it("keeps an involved starter whose numbers hit the day (Jonah Coleman, 8/20/2003 on 12/20/2026)", () => {
    const read = strictPropRead({ dob: [2003, 8, 20], game, position: "RB", jersey: "20", touchdown: depth(7, 10), needsUsage: true });
    expect(read.qualifies).toBe(true);
    expect(read.exact.length).toBeGreaterThanOrEqual(2);
  });
  it("leaves off a player with matching numbers but no prior involvement", () => {
    expect(strictPropRead({ dob: [2003, 8, 20], game, position: "RB", jersey: "20", touchdown: depth(0, 0), needsUsage: true }).qualifies).toBe(false);
  });
  it("leaves off a player when involvement could not be checked", () => {
    expect(strictPropRead({ dob: [2003, 8, 20], game, position: "RB", needsUsage: true }).qualifies).toBe(false);
  });
  it("leaves off non-scoring positions and players with no number match", () => {
    expect(strictPropRead({ dob: [2003, 8, 20], game, position: "LB", touchdown: depth(7, 10), needsUsage: true }).qualifies).toBe(false);
    const cold = strictPropRead({ dob: [1999, 3, 14], game, position: "WR", jersey: "81", touchdown: depth(4, 9), needsUsage: true });
    expect(cold.exact).toEqual([]);
    expect(cold.qualifies).toBe(false);
  });
  it("never lists more than the cap and ranks more matches first", () => {
    const players = Array.from({ length: 30 }, (_, i) => ({ name: `P${String(i).padStart(2, "0")}`, strict: { exact: [], family: [], usage: null, role: true, qualifies: true, points: i } }));
    const board = strictBoard(players);
    expect(board).toHaveLength(STRICT_BOARD_CAP);
    expect(board[0]?.name).toBe("P29");
    expect(strictBoard([{ name: "x", strict: { exact: [], family: [], usage: null, role: true, qualifies: false, points: 99 } }])).toEqual([]);
  });
});
