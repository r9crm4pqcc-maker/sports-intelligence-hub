import { useEffect, useState } from "react";
import { DEFAULT_MONTE_CARLO_ITERATIONS, runMonteCarlo, type MonteCarloResult, type MonteCarloStats } from "@/lib/monte-carlo";
import type { VoteResult } from "@/lib/vote-decode";

interface MonteCarloPanelProps {
  vote: Pick<VoteResult, "votes" | "home" | "away">;
  homeTeam: string;
  awayTeam: string;
  stats?: MonteCarloStats;
}

export function MonteCarloPanel({ vote, homeTeam, awayTeam, stats }: MonteCarloPanelProps) {
  const [sim, setSim] = useState<MonteCarloResult | null>(null);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setRunning(true);
    const runFallback = () => {
      const res = runMonteCarlo(vote, { iterations: DEFAULT_MONTE_CARLO_ITERATIONS, stats });
      if (!cancelled) {
        setSim(res);
        setRunning(false);
      }
    };
    if (typeof Worker === "undefined") {
      const timer = setTimeout(runFallback, 0);
      return () => { cancelled = true; clearTimeout(timer); };
    }
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL("../lib/monte-carlo.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ result: MonteCarloResult }>) => {
        if (!cancelled) {
          setSim(event.data.result);
          setRunning(false);
        }
        worker?.terminate();
      };
      worker.onerror = () => {
        worker?.terminate();
        runFallback();
      };
      worker.postMessage({ id: `${awayTeam}-${homeTeam}`, vote, stats, iterations: DEFAULT_MONTE_CARLO_ITERATIONS });
    } catch {
      runFallback();
    }
    return () => {
      cancelled = true;
      worker?.terminate();
    };
  }, [vote, stats, homeTeam, awayTeam]);

  return (
    <section className="rounded-2xl border border-primary/40 bg-card p-4 space-y-3" aria-label="Monte Carlo simulation">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase text-primary">
          {running ? "Running 1,000,000 simulations…" : `Monte Carlo · ${sim?.iterations.toLocaleString() ?? "1,000,000"} sims (Auto)`}
        </p>
        {sim ? <span className="text-xs font-semibold text-muted-foreground">Numerology + {sim.statsUsed.length ? sim.statsUsed.join(", ") : "no pregame stats posted"}</span> : null}
      </div>

      {sim ? (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className={sim.simPick === "away" ? "text-primary" : "text-foreground"}>
                {awayTeam} {sim.awayWinPct}% ({sim.awayWins.toLocaleString()})
              </span>
              <span className={sim.simPick === "home" ? "text-primary" : "text-foreground"}>
                {homeTeam} {sim.homeWinPct}% ({sim.homeWins.toLocaleString()})
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="bg-muted-foreground/50 transition-all" style={{ width: `${sim.awayWinPct}%` }} />
              <div className="bg-primary transition-all" style={{ width: `${sim.homeWinPct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
              <p className="text-muted-foreground">Decoded Winner</p>
              <p className="font-bold text-foreground">{sim.simPick === "home" ? homeTeam : awayTeam}</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
              <p className="text-muted-foreground">95% CI</p>
              <p className="font-bold text-foreground">±{sim.ci95Pct}%</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
              <p className="text-muted-foreground">Avg Edge (P05–P95)</p>
              <p className="font-bold text-foreground">
                {sim.avgMargin > 0 ? "+" : ""}{sim.avgMargin} ({sim.marginP05} to {sim.marginP95})
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-2">
              <p className="text-muted-foreground">Upset / Volatility</p>
              <p className="font-bold text-foreground">{sim.upsetRate}% · {sim.volatility}</p>
            </div>
          </div>
        </>
      ) : (
        <div className="h-20 animate-pulse rounded-lg bg-muted/40" />
      )}
    </section>
  );
}
        </div>
      )}
    </div>
  );
}