import { useEffect, useState } from "react";
import { simulateMatchup } from "@/lib/monte-carlo-queue";
import { DEFAULT_MONTE_CARLO_ITERATIONS, type MonteCarloResult, type MonteCarloStats } from "@/lib/monte-carlo";
import type { VoteResult } from "@/lib/vote-decode";

interface MonteCarloPanelProps {
  vote: Pick<VoteResult, "votes" | "home" | "away">;
  homeTeam: string;
  awayTeam: string;
  stats?: MonteCarloStats;
  simulation?: MonteCarloResult;
  managed?: boolean;
  error?: string;
}

export function SimulationProbabilities({ simulation, homeTeam, awayTeam }: { simulation?: MonteCarloResult; homeTeam: string; awayTeam: string }) {
  const winner = simulation?.simPick === "away" ? awayTeam : homeTeam;
  const home = simulation?.simPick === "home";
  return <div className="space-y-2" aria-label="Simulation probabilities">
    {simulation ? <>
      <p className="text-xs font-semibold text-foreground break-words">{winner}</p>
      <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
        <div><p className="text-muted-foreground">Pure Numerology</p><p className="text-lg font-bold text-foreground">{home ? simulation.pureHomeWinPct : simulation.pureAwayWinPct}%</p></div>
        <div><p className="text-muted-foreground">Combined</p><p className="text-lg font-bold text-primary">{home ? simulation.homeWinPct : simulation.awayWinPct}%</p></div>
      </div>
      {simulation.highConflict ? <p role="status" className="text-xs font-semibold text-destructive">High Conflict – reduce unit size · {simulation.conflictPct} pp</p> : null}
    </> : <p className="text-xs text-muted-foreground" role="status">Running 1,000,000 simulations…</p>}
  </div>;
}

export function MonteCarloPanel({ vote, homeTeam, awayTeam, stats, simulation, managed = false, error }: MonteCarloPanelProps) {
  const [result, setResult] = useState<MonteCarloResult | null>(null);
  const [failed, setFailed] = useState("");
  const inputKey = JSON.stringify({ vote, stats });
  useEffect(() => {
    if (managed) return;
    let stopped = false;
    setResult(null); setFailed("");
    void simulateMatchup(vote, stats ?? {}).then(sim => { if (!stopped) setResult(sim); }).catch(() => { if (!stopped) setFailed("Simulation unavailable. Your saved read is unchanged."); });
    return () => { stopped = true; };
  }, [inputKey, managed]);
  const sim = managed ? simulation : result;
  return <section className="rounded-lg border border-primary/40 bg-card p-4 space-y-3" aria-label="Monte Carlo simulation">
    <p className="text-xs font-bold uppercase text-primary">Monte Carlo · {DEFAULT_MONTE_CARLO_ITERATIONS.toLocaleString()} paired trials · Auto</p>
    {error || failed ? <p role="alert" className="text-sm text-destructive">{error || failed}</p> : null}
    <SimulationProbabilities simulation={sim ?? undefined} homeTeam={homeTeam} awayTeam={awayTeam} />
    {sim ? <>
      <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
        <p className="text-muted-foreground">Combined: {awayTeam} <strong className="text-foreground">{sim.awayWinPct}%</strong></p>
        <p className="text-muted-foreground">Combined: {homeTeam} <strong className="text-foreground">{sim.homeWinPct}%</strong></p>
        <p className="text-muted-foreground">Sampling uncertainty <strong className="text-foreground">±{sim.ci95Pct} pp</strong></p>
        <p className="text-muted-foreground">Volatility <strong className="text-foreground">{sim.volatility}</strong></p>
      </div>
      <p className="text-xs text-muted-foreground">Included: {sim.statsUsed.join(", ") || "Numerology only; statistics unavailable"}</p>
      {sim.statsMissing.length ? <p className="text-xs text-muted-foreground">Excluded: {sim.statsMissing.join(", ")}</p> : null}
      <p className="text-xs text-muted-foreground">Model estimates, not measured accuracy. Sampling uncertainty does not include model error.</p>
    </> : null}
  </section>;
}
