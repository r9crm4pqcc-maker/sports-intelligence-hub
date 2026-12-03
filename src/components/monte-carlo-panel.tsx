import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { DEFAULT_MONTE_CARLO_ITERATIONS, runMonteCarlo } from "@/lib/monte-carlo";
import type { VoteResult } from "@/lib/vote-decode";

interface MonteCarloPanelProps {
  vote: Pick<VoteResult, "votes" | "home" | "away">;
  homeTeam: string;
  awayTeam: string;
}

export function MonteCarloPanel({ vote, homeTeam, awayTeam }: MonteCarloPanelProps) {
  const [open, setOpen] = useState(false);
  const [runCount, setRunCount] = useState(0);

  const sim = useMemo(() => {
    if (!open) return null;
    const seed = runCount === 0 ? undefined : ((Date.now() ^ (runCount * 2654435761)) >>> 0);
    return runMonteCarlo(vote, { iterations: DEFAULT_MONTE_CARLO_ITERATIONS, seed });
  }, [open, runCount, vote]);

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full rounded-lg border border-border bg-muted py-2 text-[11px] font-bold tracking-[0.12em] text-foreground transition hover:border-primary/60"
      >
        {open ? "HIDE 10K MONTE CARLO SIM" : "RUN 10K MONTE CARLO SIM"}
      </button>

      {open && sim && (
        <div className="mt-2 rounded-lg border border-border bg-card p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold tracking-[0.08em] text-primary">
              MONTE CARLO · {sim.iterations.toLocaleString()} SIMS
            </p>
            <button
              type="button"
              onClick={() => setRunCount((c) => c + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 text-[10px] font-bold text-foreground hover:border-primary/60"
            >
              <RefreshCw className="h-3 w-3" /> Re-run 10k
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className={sim.simPick === "away" ? "text-primary" : "text-foreground"}>
                {awayTeam} {sim.awayWinPct}% ({sim.awayWins.toLocaleString()})
              </span>
              <span className={sim.simPick === "home" ? "text-primary" : "text-foreground"}>
                {homeTeam} {sim.homeWinPct}% ({sim.homeWins.toLocaleString()})
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="bg-muted-foreground/60 transition-all" style={{ width: `${sim.awayWinPct}%` }} />
              <div className="bg-primary transition-all" style={{ width: `${sim.homeWinPct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-4">
            <div className="rounded-md border border-border bg-muted/40 px-2 py-1.5">
              <p className="text-muted-foreground">Sim Winner</p>
              <p className="font-bold text-foreground">{sim.simPick === "home" ? homeTeam : awayTeam}</p>
            </div>
            <div className="rounded-md border border-border bg-muted/40 px-2 py-1.5">
              <p className="text-muted-foreground">95% CI</p>
              <p className="font-bold text-foreground">±{sim.ci95Pct}%</p>
            </div>
            <div className="rounded-md border border-border bg-muted/40 px-2 py-1.5">
              <p className="text-muted-foreground">Avg Edge (P05–P95)</p>
              <p className="font-bold text-foreground">
                {sim.avgMargin > 0 ? "+" : ""}{sim.avgMargin} ({sim.marginP05} to {sim.marginP95})
              </p>
            </div>
            <div className="rounded-md border border-border bg-muted/40 px-2 py-1.5">
              <p className="text-muted-foreground">Upset / Volatility</p>
              <p className="font-bold text-foreground">{sim.upsetRate}% · {sim.volatility}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}