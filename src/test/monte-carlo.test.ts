import { describe, expect, it } from "vitest";
import { DEFAULT_MONTE_CARLO_ITERATIONS, runMonteCarlo } from "@/lib/monte-carlo";
import { runVotes, type Vote } from "@/lib/vote-decode";
import nfl2026 from "@/lib/nfl-season-2026.json";

describe("10k Monte Carlo sports simulator", () => {
  it("runs 10,000 simulations by default and sums wins exactly to 10,000", () => {
    const votes: Vote[] = [
      { side: "home", weight: 12, appliedWeight: 12, layer: "Number pairs", reason: "Strong home edge" },
      { side: "away", weight: 4, appliedWeight: 4, layer: "Colors", reason: "Light away edge" },
    ];
    const sim = runMonteCarlo({ votes, home: 12, away: 4 }, { seed: 42 });
    expect(sim.iterations).toBe(DEFAULT_MONTE_CARLO_ITERATIONS);
    expect(sim.homeWins + sim.awayWins).toBe(10_000);
    expect(sim.simPick).toBe("home");
    expect(sim.homeWinPct).toBeGreaterThan(75);
  });

  it("stays near 50/50 for an even matchup and changes with a new seed", () => {
    const votes: Vote[] = [
      { side: "home", weight: 10, appliedWeight: 10, layer: "Team core", reason: "Home core" },
      { side: "away", weight: 10, appliedWeight: 10, layer: "Team core", reason: "Away core" },
    ];
    const a = runMonteCarlo({ votes, home: 10, away: 10 }, { seed: 101 });
    const b = runMonteCarlo({ votes, home: 10, away: 10 }, { seed: 202 });
    expect(a.homeWinPct).toBeGreaterThan(45);
    expect(a.homeWinPct).toBeLessThan(55);
    expect(a.homeWins).not.toBe(b.homeWins);
  });

  it("restored peak-accuracy weights hit 122/162 on 2026 NFL and 12/12 on Nov 15", () => {
    let hits = 0;
    let nov15Hits = 0;
    let nov15Total = 0;
    for (const g of nfl2026.games) {
      const r = runVotes({ ...(g.input as any), league: "NFL", codeMode: "learned" });
      if (r.pick === g.userPick) hits++;
      if (g.date === "2026-11-15") {
        nov15Total++;
        if (r.pick === g.userPick) nov15Hits++;
      }
    }
    expect(hits).toBe(122);
    expect(nov15Total).toBe(12);
    expect(nov15Hits).toBe(12);
  });
});