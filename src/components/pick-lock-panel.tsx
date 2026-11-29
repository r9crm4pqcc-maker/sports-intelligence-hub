import { useState } from "react";
import { Button } from "./ui/button";
import { usePickLocks } from "@/lib/use-pick-locks";
import type { Side } from "@/lib/sports-pick-lock";
import { sportsWeightSnapshot } from "@/lib/sports-weights";

const WEIGHTS_VERSION = sportsWeightSnapshot().version;

/** Lock a pick for one game before kickoff. Shows an error if kickoff has passed. */
export function LockPickButtons({ id, league, kickoffIso, home, away }: {
  id: string; league: string; kickoffIso: string; home: string; away: string;
}) {
  const { lock, locks, ready } = usePickLocks();
  const [error, setError] = useState("");
  const existing = locks.find(l => l.id === id);
  const choose = (pick: Side) => {
    try { setError(""); lock({ id, league, kickoffIso, pick, weightsVersion: WEIGHTS_VERSION }); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not lock pick"); }
  };
  return (
    <div className="mt-2 space-y-1">
      {existing ? (
        <p className="text-xs text-muted-foreground">Locked: {existing.pick === "home" ? home : away}</p>
      ) : (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={!ready} onClick={() => choose("away")}>{away}</Button>
          <Button size="sm" variant="outline" disabled={!ready} onClick={() => choose("home")}>{home}</Button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Lists locked picks, grades finished games, and shows the running record. */
export function PickLockPanel() {
  const { locks, ready, status, grade, summary } = usePickLocks();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setMessage("");
    try {
      const n = await grade();
      setMessage(n ? `Graded ${n} finished game${n === 1 ? "" : "s"}.` : "No new finished games.");
    } catch {
      setMessage("Could not reach the scores feed. Try again.");
    } finally { setBusy(false); }
  };
  const pct = summary.total === 0 ? "—" : `${Math.round(summary.rate * 100)}%`;
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <Button size="sm" disabled={!ready || busy} onClick={run}>{busy ? "Grading…" : "Grade finished games"}</Button>
        <span className="text-xs text-muted-foreground">{status}</span>
      </div>
      {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
      <p className="text-sm">
        Record: {summary.hits}–{summary.total - summary.hits} ({pct})
        {summary.total > 0 && <> · 95% range {Math.round(summary.interval.low * 100)}–{Math.round(summary.interval.high * 100)}%</>}
        {summary.skipped > 0 && <> · {summary.skipped} not yet graded</>}
      </p>
      <ul className="space-y-1 text-xs">
        {locks.map(l => (
          <li key={l.id}>
            {l.league} · game {l.id} · pick {l.pick} · {l.graded ? (l.correct ? "correct" : "missed") : "pending"}
          </li>
        ))}
      </ul>
    </section>
  );
}
