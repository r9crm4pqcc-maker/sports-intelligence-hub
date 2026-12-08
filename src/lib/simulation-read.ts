import type { ESPNGame } from "./espn";
import type { DeskRead, Grade } from "./sports-desk";
import type { MonteCarloResult, MonteCarloStats } from "./monte-carlo";
import type { VoteInput, VoteResult } from "./vote-decode";
import type { SimulationEvidence } from "./sports-simulation-data";

export function combinedSimulationRead(game: ESPNGame, read: DeskRead, simulation: MonteCarloResult,
  input: VoteInput, vote: Pick<VoteResult, "votes" | "home" | "away">, evidence: SimulationEvidence): DeskRead {
  const pick = simulation.simPick;
  const pickName = pick === "home" ? game.homeTeam : game.awayTeam;
  const pct = pick === "home" ? simulation.homeWinPct : simulation.awayWinPct;
  const grade: Grade = pct >= 70 ? "Strong" : pct >= 58 ? "Play" : "Lean";
  const risks = ["Model probabilities are not a guarantee or measured accuracy.",
    ...(simulation.highConflict ? ["High Conflict – reduce unit size"] : []),
    ...(simulation.statsMissing.length ? [`Missing: ${simulation.statsMissing.join(", ")}.`] : []),
    "Late lineup changes and officiating can change the outcome."];
  const spread = (side: "home" | "away") => {
    const raw = side === "home" ? game.odds.spreadHome : game.odds.spreadAway;
    if (raw == null || raw.trim() === "" || !/^[+-]?\d+(\.\d+)?$/.test(raw.trim())) return null;
    return Number(raw);
  };
  const homeLine = spread("home") ?? (spread("away") != null ? -(spread("away") ?? 0) : null);
  const scores = simulation.scores;
  const coverHome = scores && homeLine != null ? scores.marginMean + homeLine >= 0 : null;
  const coverName = coverHome === true ? game.homeTeam : game.awayTeam;
  const coverLine = coverHome === true ? homeLine : homeLine == null ? null : -homeLine;
  const totalLine = game.odds.overUnder?.trim() ? Number(game.odds.overUnder) : NaN;
  const over = scores && Number.isFinite(totalLine) ? scores.totalMean >= totalLine : null;
  const ud = vote && "universalDay" in vote ? (vote as VoteResult).universalDay?.reduced : undefined;
  const tempo = ud === 1 || ud === 3 ? "Faster tempo" : ud === 4 || ud === 6 || ud === 8 ? "Slower / grind tempo" : "Mixed tempo";
  const anchor = scores ? `90% modeled score ranges: ${game.awayTeam} ${scores.away.join("–")}; ${game.homeTeam} ${scores.home.join("–")}.` : "Score range unavailable: insufficient completed pregame scoring history.";
  const supports = [`Combined 1,000,000-run model: ${pct}% for ${pickName}.`];
  const factors = read.factors.filter(factor => factor.family !== "sports").concat(simulation.factorImpacts.map(factor => ({
    key: factor.label, family: "sports" as const, label: factor.label, edge: factor.homePctChange,
    detail: `${Math.round(factor.weight * 100)}% of the statistical layer; removing this factor changes home win probability by approximately ${factor.homePctChange >= 0 ? "+" : ""}${factor.homePctChange} percentage points.`,
    status: factor.label === "Injuries" ? "unconfirmed" as const : "confirmed" as const,
  })), simulation.statsMissing.map(label => ({ key: label, family: "sports" as const, label, edge: null,
    detail: "Unavailable from pregame evidence; excluded from this simulation.", status: "missing" as const })));
  return { ...read, pick, pickName, edge: (simulation.homeWinPct - simulation.awayWinPct) / 100, avoid: false, lean: null,
    simulation, simulationInput: { input, vote, stats: evidence.stats, sourceUrl: evidence.sourceUrl, observedAt: evidence.observedAt, starters: evidence.starters },
    factors, missing: simulation.statsMissing,
    markets: [
      { market: "moneyline", selection: pickName, side: pick, grade, featured: true, range: `${pct}% combined · ${anchor}`, supports, risks },
      { market: "spread", selection: coverHome == null || coverLine == null ? "Cover lean unavailable" : `${coverName} ${coverLine > 0 ? "+" : ""}${coverLine}`,
        side: coverHome == null ? "pass" : coverHome ? "home" : "away", grade: coverHome == null ? "Pass" : "Lean", range: anchor, supports, risks },
      { market: "total", selection: over == null ? "Total lean unavailable" : `${over ? "Over" : "Under"} ${totalLine}`,
        side: over == null ? "pass" : over ? "over" : "under", grade: over == null ? "Pass" : "Lean", range: `${tempo} (Universal Day ${ud ?? "—"}). ${anchor}`, supports, risks },
    ] };
}

export type SimulationInputs = { input: VoteInput; vote: Pick<VoteResult, "votes" | "home" | "away">; stats: MonteCarloStats;
  sourceUrl: string; observedAt: string; starters: SimulationEvidence["starters"] };