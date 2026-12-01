import { describe, expect, it } from "vitest";
import { calibratedWeightDetails } from "@/lib/sports-weights";

// Each sport in Learned Code uses its own highest-accuracy weights, not one shared set.
describe("Learned Code per-sport weights", () => {
  const vote = { side: "home", weight: 1, layer: "Game-day energy", reason: "Challenging date match" } as never;


  it("a sport without its own fit falls back to the shared weight", () => {
    expect(calibratedWeightDetails("WNBA", vote, "learned")).toEqual({ multiplier: 0.05, source: "global" });
  });
});

import history from "@/lib/sports-backtest-history.json";
import { runVotes } from "@/lib/vote-decode";
// Historical thresholds belonged to the retired records/hour/astrology model.
// The kept-layer policy must instead remain invariant to removed inputs on real replay rows.
describe("Kept-layer policy on saved games", () => {
  const rows = (history as any).days.flatMap((d:any)=>d.rows).filter((r:any)=>r.input);
  it("does not use records to alter any saved matchup",()=>{
    expect(rows.length).toBeGreaterThan(0);
    for(const row of rows) {
      const baseline=runVotes({...row.input,league:row.league});
      const changed=runVotes({...row.input,league:row.league,home:{...row.input.home,record:"999-0",streak:"W99",h2hWins:999},away:{...row.input.away,record:"0-999",streak:"L99",h2hWins:0}});
      expect([changed.home,changed.away,changed.pick]).toEqual([baseline.home,baseline.away,baseline.pick]);
    }
  });
});

import { signRelation, signBond, chineseMonthSign, reduceNum } from "@/lib/vote-decode";
import { COMPAT } from "@/lib/sports-decode";
import { reduce } from "@/lib/numerology";
import { learnedColorNumber } from "@/lib/sports-color-code";
// User's zodiac chart: Rat & Ox are soulmates; Horse & Dog are best friends (not soulmates); Horse & Goat are not a friendly pair.
describe("Chinese zodiac chart", () => {
  it("Rat and Ox are soulmates", () => { expect(signRelation("Rat", "Ox")).toBe("friend"); expect(signBond("Ox", "Rat")).toBe("soulmates"); });
  it("Horse and Dog are best friends", () => { expect(signRelation("Dog", "Horse")).toBe("friend"); expect(signBond("Horse", "Dog")).toBe("best friends"); });
  it("Horse and Goat are not a friendly pair", () => { expect(signRelation("Goat", "Horse")).toBe("neutral"); });
  it("Rat and Horse are enemies", () => { expect(signRelation("Rat", "Horse")).toBe("enemy"); });
  it("animal months turn on the 6th: Feb 5 is Ox, Feb 6 is Tiger", () => {
    expect(chineseMonthSign(2, 5)).toBe("Ox");
    expect(chineseMonthSign(2, 6)).toBe("Tiger");
    expect(chineseMonthSign(3, 5)).toBe("Tiger");
  });
});
// Only a pure 2 is 2; any bigger number reducing to 2 is 11 energy.
describe("2 vs 11", () => {
  it("2 stays 2", () => { expect(reduceNum(2)).toBe(2); expect(reduce(2)).toBe(2); });
  it("20, 101 and 200 read as 11", () => {
    for (const n of [20, 101, 200]) { expect(reduceNum(n)).toBe(11); expect(reduce(n)).toBe(11); }
  });
});
describe("Color numbers", () => {
  it("silver is 4 and orange is 33", () => { expect(learnedColorNumber("Silver")).toBe(4); expect(learnedColorNumber("Orange")).toBe(33); });
});
describe("Life Path compatibility matrix", () => {
  it("11 is friendly with 11, 22 and 33; 22 is friendly with 11", () => {
    expect(COMPAT[11].friendly).toEqual([7, 1, 3, 11, 22, 33]);
    expect(COMPAT[22].friendly).toEqual([8, 6, 7, 11]);
  });
});
// Frequency lock is weighted strongly in Learned Code.
describe("Frequency lock weight", () => {
  it("uses multiplier 4", () => {
    const vote = { side: "home", weight: 1, layer: "Number pairs", reason: "Frequency lock — X Life Path 1 matches the 1 Universal Day" } as never;
    expect(calibratedWeightDetails("NFL", vote, "learned").multiplier).toBe(4);
  });
});

import replay from "@/lib/sports-replay-games.json";
describe("Kept-layer policy across sports replay",()=>{
  it.each(["NFL","NBA","NHL"])("ignores kickoff-hour changes across saved %s games",league=>{
    const rows=Object.values(replay as Record<string,any>).filter(r=>r.league===league);
    expect(rows.length).toBeGreaterThan(0);
    for(const r of rows) {
      const before=runVotes({...r.input,hour:0}), after=runVotes({...r.input,hour:23});
      expect([after.home,after.away,after.pick]).toEqual([before.home,before.away,before.pick]);
    }
  });
});
import season from "@/lib/nfl-season-2026.json";
describe("User NFL season labels",()=>{
  it("retains all 161 decided games without rewriting their labels",()=>expect((season as any).games.filter((g:any)=>g.userPick).length).toBe(161));
});
