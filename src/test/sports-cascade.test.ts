import { describe, expect, it } from "vitest";
import season from "@/lib/nfl-season-2026.json";
import { CASCADE_ITERATIONS, runCascade, simulateCascade } from "@/lib/sports-cascade";
import { chartKey, dayRel, matchupRel } from "@/lib/sports-compat-chart";
import { buildPatternMemory, patternStatus, type LedgerRow } from "@/lib/sports-patterns";
import { replaySeason } from "@/lib/sports-pattern-seed";
import { runVotes } from "@/lib/vote-decode";

const games = (season as any).games as any[];

describe("ordered cascade", () => {
  it("names a winner for every stored game and never passes", () => {
    for (const item of games) {
      const cascade = runCascade(runVotes(item.input), { homeName: item.game.homeTeam, awayName: item.game.awayTeam });
      expect(["home", "away"]).toContain(cascade.pick);
      expect(cascade.steps.find((step) => step.side)?.tier).toBe(cascade.decider);
    }
  });

  it("runs exactly 1,000,000 simulations and the simulated winner matches the pick", () => {
    expect(CASCADE_ITERATIONS).toBe(1_000_000);
    for (const item of games.slice(0, 12)) {
      const cascade = runCascade(runVotes(item.input), { homeName: item.game.homeTeam, awayName: item.game.awayTeam, statsEdge: cascade_edge(item) });
      const sim = simulateCascade(cascade, item.id);
      expect(sim.iterations).toBe(1_000_000);
      expect(sim.homeWins + sim.awayWins).toBe(1_000_000);
      expect(sim.simPick).toBe(cascade.pick);
      expect(sim.confidence).toBeGreaterThan(50);
      expect(simulateCascade(cascade, item.id).homeWins).toBe(sim.homeWins);
    }
  });

  it("a lower tier never reverses the deciding tier", () => {
    const vote: any = { entities: [], universalDay: { compound: 7, reduced: 7 }, dayOfMonth: { compound: 7, reduced: 7 }, yearSign: "Horse", monthSign: "Rat",
      reads: { home: { lp: { compound: 6, reduced: 6 }, name: { compound: 7, reduced: 7 }, enemyYear: false, hits: [] }, away: { lp: { compound: 1, reduced: 1 }, name: { compound: 9, reduced: 9 }, enemyYear: false, hits: [] } } };
    const cascade = runCascade(vote, { homeName: "Home", awayName: "Away" });
    // On the restored percentage chart 6 and 1 are neutral, so the day is the first tier with a side.
    expect(cascade.decider).toBe("day");
    expect(cascade.pick).toBe("away");
    expect(cascade.steps.find((step) => step.tier === "day")?.side).toBe("away");
  });
});

function cascade_edge(item: any) { return item.id.endsWith("1") ? -0.6 : 0.6; }

describe("sports number chart", () => {
  it("has no 2 row: a compound that reduces to 2 reads as 11, and 28 stays whole", () => {
    expect(chartKey({ compound: 20, reduced: 11 })).toBe(11);
    expect(chartKey({ compound: 28, reduced: 1 })).toBe(28);
    expect(dayRel(1, 7)).toBe(1);
    expect(dayRel(1, 9)).toBe(-1);
    // The percentage chart reads 33 and 9 as enemies both ways, so neither side leads.
    expect(matchupRel(33, 9)).toBe(0);
    expect(matchupRel(9, 33)).toBe(0);
  });
});

describe("pattern memory", () => {
  const row = (id: string, date: string, winner: "home" | "away"): LedgerRow => ({ id, league: "NFL", date, ud: 5, home: ["lp:7|ud:5"], away: ["lp:9|ud:5"], winner, total: 50 });
  it("only counts games dated before the game being read", () => {
    const rows = [row("a", "2026-09-01", "home"), row("b", "2026-09-08", "home"), row("c", "2026-09-15", "home")];
    expect(buildPatternMemory(rows, "NFL", "2026-09-08").stats.get("lp:7|ud:5")?.n).toBe(1);
    expect(buildPatternMemory(rows, "NFL").stats.get("lp:7|ud:5")?.n).toBe(3);
  });
  it("keeps small samples on watch instead of calling them locks", () => {
    expect(patternStatus(2, 2)).toBe("Watching");
    expect(patternStatus(8, 8)).toBe("Lock");
    expect(patternStatus(8, 0)).toBe("Fade");
  });
  it("replays the stored season walk-forward", () => {
    const replay = replaySeason(games);
    expect(replay.rows.length).toBeGreaterThan(150);
    console.log(`REPLAY ${replay.hits}/${replay.graded}`);
    const by = new Map<string, [number, number]>();
    for (const r of replay.rows) { if (r.winner === "tie") continue; const t = by.get(r.decider!) ?? [0, 0]; t[1]++; if (r.pick === r.winner) t[0]++; by.set(r.decider!, t); }
    console.log(JSON.stringify([...by]));
  });
});

describe("pattern seeds for every league on file", () => {
  it("replays each league walk-forward and never mixes leagues", async () => {
    const { loadPatternSeeds } = await import("@/lib/sports-pattern-seed");
    const seeds = await loadPatternSeeds();
    expect(seeds.size).toBeGreaterThan(1);
    const ids = new Set<string>();
    for (const [league, replay] of seeds) {
      console.log(`SEED ${league} ${replay.hits}/${replay.graded} rows ${replay.rows.length}`);
      for (const row of replay.rows) {
        expect(row.league).toBe(league);
        expect(ids.has(row.id)).toBe(false);
        ids.add(row.id);
      }
    }
  });
});

describe("confidence stays honest", () => {
  it("never climbs toward certainty just because lower tiers agree", async () => {
    const { pickChance } = await import("@/lib/sports-cascade");
    const agree = Array.from({ length: 8 }, () => ({ side: "home" as const, hold: 0.6, tier: "day" as const }));
    expect(pickChance(agree)).toBeLessThan(0.75);
    expect(pickChance(agree)).toBeGreaterThan(0.6);
    const split = [agree[0]!, ...Array.from({ length: 6 }, () => ({ side: "away" as const, hold: 0.6, tier: "head" as const }))];
    expect(pickChance(split)).toBeLessThan(0.6);
    expect(pickChance(split)).toBeGreaterThanOrEqual(0.51);
  });
});

describe("head-to-head chart leads, then the day read", () => {
  const num = (n: number) => ({ compound: n, reduced: n });
  const base = (homeLp: number, awayLp: number, ud: number): any => ({ entities: [], universalDay: num(ud), dayOfMonth: num(ud), yearSign: "Horse", monthSign: "Rat",
    reads: { home: { lp: num(homeLp), name: num(7), enemyYear: false, hits: [] }, away: { lp: num(awayLp), name: num(9), enemyYear: false, hits: [] } } });

  it("reads the chart before the day and the day never reverses it", () => {
    const steps = runCascade(base(6, 1, 7), { homeName: "Home", awayName: "Away" }).steps.map((s) => s.tier);
    expect(steps.indexOf("head")).toBeLessThan(steps.indexOf("day"));
    for (const item of games) {
      const c = runCascade(runVotes(item.input), { homeName: item.game.homeTeam, awayName: item.game.awayTeam });
      const head = c.steps.find((s) => s.tier === "head");
      if (head?.side && c.decider !== "injury" && c.decider !== "patterns") { expect(c.decider).toBe("head"); expect(c.pick).toBe(head.side); }
    }
  });

  it("counts the listed key player as the starter in pro basketball only", () => {
    const person = (side: string, name: string, lp: number) => ({ side, role: "player", name, lp: num(lp), py: num(lp), pm: num(lp) });
    const vote = base(5, 5, 8);
    vote.entities = [person("home", "Home Star", 8), person("away", "Away Star", 4)];
    const tier = (league?: string) => runCascade(vote, { homeName: "Home", awayName: "Away", league }).steps.find((s) => s.tier === "starter");
    expect(tier("NFL")?.side).toBe(null);
    expect(tier("NHL")?.side).toBe(null);
    expect(tier()?.side).toBe(null);
    expect(tier("NBA")?.detail).toContain("Home Star");
    // An undated key player is never replaced by the next dated teammate.
    vote.entities = [{ side: "home", role: "player", name: "No Date" }, person("home", "Bench", 8), person("away", "Away Star", 4)];
    expect(tier("NBA")?.side).toBe(null);
    expect(tier("NBA")?.detail).not.toContain("Bench");
  });
});
