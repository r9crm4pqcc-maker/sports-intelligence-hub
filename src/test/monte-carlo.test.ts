import { describe, expect, it } from "vitest";
import { DEFAULT_MONTE_CARLO_ITERATIONS, runMonteCarlo } from "@/lib/monte-carlo";
import { parseConfirmedStarters } from "@/lib/espn-lineups";
import { buildRead, DEFAULT_WEIGHTS } from "@/lib/sports-desk";
import type { Vote } from "@/lib/vote-decode";
import type { ESPNGame } from "@/lib/espn";

describe("1M Monte Carlo sports simulator", () => {
  it("runs 1,000,000 simulations by default and sums wins exactly to 1,000,000", () => {
    const votes: Vote[] = [
      { side: "home", weight: 12, appliedWeight: 12, layer: "Number pairs", reason: "Strong home edge" },
      { side: "away", weight: 4, appliedWeight: 4, layer: "Colors", reason: "Light away edge" },
    ];
    const sim = runMonteCarlo(
      { votes, home: 12, away: 4 },
      { seed: 42, stats: { homeWinRate: 0.7, awayWinRate: 0.4, neutralSite: false, league: "NFL", homeOuts: 1, awayOuts: 3 } },
    );
    expect(sim.iterations).toBe(DEFAULT_MONTE_CARLO_ITERATIONS);
    expect(sim.iterations).toBe(1_000_000);
    expect(sim.homeWins + sim.awayWins).toBe(1_000_000);
    expect(sim.simPick).toBe("home");
    expect(sim.homeWinPct).toBeGreaterThan(75);
    expect(sim.statsUsed).toContain("Records");
    expect(sim.statsEdge).toBeGreaterThan(0);
  });

  it("stays near 50/50 for an even matchup and changes with a new seed", () => {
    const votes: Vote[] = [
      { side: "home", weight: 10, appliedWeight: 10, layer: "Team core", reason: "Home core" },
      { side: "away", weight: 10, appliedWeight: 10, layer: "Team core", reason: "Away core" },
    ];
    const a = runMonteCarlo({ votes, home: 10, away: 10 }, { iterations: 10_000, seed: 101 });
    const b = runMonteCarlo({ votes, home: 10, away: 10 }, { iterations: 10_000, seed: 202 });
    expect(a.homeWinPct).toBeGreaterThan(45);
    expect(a.homeWinPct).toBeLessThan(55);
    expect(a.homeWins).not.toBe(b.homeWins);
  });

  it("distinguishes confirmed starters from probables for MLB, NHL, and Soccer", () => {
    const mlb = parseConfirmedStarters(
      {
        header: { competitions: [{ competitors: [{ homeAway: "home", team: { id: "1" }, probables: [{ athlete: { displayName: "Tarik Skubal" } }] }] }] },
        rosters: [{ team: { id: "2" }, homeAway: "away", roster: [{ starter: true, position: { abbreviation: "SP" }, athlete: { displayName: "Chris Sale" } }] }],
      },
      "MLB",
      "1",
      "2",
    );
    expect(mlb.away.status).toBe("confirmed");
    expect(mlb.away.name).toBe("Chris Sale");
    expect(mlb.home.status).toBe("probable");
    expect(mlb.home.name).toBe("Tarik Skubal");

    const nhl = parseConfirmedStarters(null, "NHL", "1", "2", { home: { common: "Igor Shesterkin", confirmedStarter: true } });
    expect(nhl.home.status).toBe("confirmed");
    expect(nhl.home.name).toBe("Igor Shesterkin");
    expect(nhl.away.status).toBe("unconfirmed");
  });

  it("scores total tempo vibrations and keeps predicted winner on spread/total markets", () => {
    const game: ESPNGame = {
      id: "g1", league: "NFL", status: "pre", statusDetail: "", startTime: "2026-11-23T20:15Z",
      homeTeam: "Washington Commanders", homeAbbr: "WSH", homeRecord: "7-3", homeScore: "",
      awayTeam: "Cincinnati Bengals", awayAbbr: "CIN", awayRecord: "5-5", awayScore: "",
      odds: { spreadHome: "-3.5", overUnder: "48.5" },
    };
    const fakeVote: any = {
      votes: [], entities: [], notes: [], missing: [],
      reads: { home: {}, away: {} },
      pick: "home", call: "play",
      universalDay: { compound: 10, reduced: 1 },
      dayOfMonth: { compound: 23, reduced: 5 },
    };
    const read = buildRead(game, fakeVote, [], [], true, DEFAULT_WEIGHTS);
    const total = read.markets.find((m) => m.market === "total");
    expect(total?.side).toBe("over");
    expect(total?.selection).toBe("Over 48.5");
    expect(total?.range).toContain("Predicted winner: Washington Commanders");
  });
});