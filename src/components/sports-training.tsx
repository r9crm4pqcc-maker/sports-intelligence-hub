import { createContext, useContext, useEffect, useMemo, useRef, useCallback, type ReactNode } from "react";
import { Button } from "./ui/button";
import { useSportsDocument } from "@/lib/use-sports-document";
import { EMPTY_FEEDBACK, replaceCorrection, recordFinalWinners, reviewWinnerCorrection, type SportsFeedback, type WinnerCorrection, type ResultObservation } from "@/lib/sports-feedback";
import type { VoteInput } from "@/lib/vote-decode";
import { displayDate } from "@/lib/display-date";
const TrainingContext = createContext<{ state: SportsFeedback; save: (row: WinnerCorrection) => void; remove: (id: string, league: string) => void; record: (observations: ResultObservation[]) => void; ready: boolean; saveStatus: string } | null>(null);
export function SportsTrainingProvider({ children }: { children: ReactNode }) {
  const document = useSportsDocument<SportsFeedback>("training", "sports", EMPTY_FEEDBACK);
  const latest = useRef(document);
  latest.current = document;
  const update = useCallback((corrections: WinnerCorrection[]) => {
    const current = latest.current;
    const next = { ...current.value, corrections, leagues: {}, pending: [], report: "Results saved separately from forecasts. Layer order unchanged." };
    latest.current = { ...current, value: next };
    current.change(next);
  }, []);
  const save = useCallback((row: WinnerCorrection) => {
    if (!latest.current.ready) return;
    const previous = latest.current.value.corrections.find(r => r.id === row.id);
    update(replaceCorrection(latest.current.value.corrections, { ...row, source: "manual", ...(previous?.forecast ? { forecast: previous.forecast } : {}) }));
  }, [update]);
  const record = useCallback((observations: ResultObservation[]) => {
    const current = latest.current;
    if (!current.ready) return;
    const next = recordFinalWinners(current.value.corrections, observations, new Date().toISOString());
    if (next !== current.value.corrections) update(next);
  }, [update]);
  const remove = useCallback((id: string) => update(latest.current.value.corrections.filter(r => r.id !== id)), [update]);
  return <TrainingContext.Provider value={{ state: document.value, save, remove, record, ready: document.ready, saveStatus: document.status }}>{children}</TrainingContext.Provider>;
}
export function useSportsResultRecorder() {
  const context = useContext(TrainingContext);
  return { record: context?.record, ready: context?.ready ?? false };
}
export function useAutomaticWinners(observations: ResultObservation[]) {
  const { record, ready } = useSportsResultRecorder();
  useEffect(() => { if (ready) record?.(observations); }, [ready, record, observations]);
}
export function SportsOutcomeReview({ league, date }: { league: string; date: string }) {
  const context = useContext(TrainingContext);
  const rows = useMemo(() => context?.state.corrections.filter(r => r.league === league && r.settled && `${r.input.year}-${String(r.input.month).padStart(2,"0")}-${String(r.input.day).padStart(2,"0")}` === date).map(row => ({ row, review: reviewWinnerCorrection(row) })) ?? [], [context?.state.corrections, league, date]);
  if (!rows.length) return null;
  const matches = rows.filter(r => r.review.status === "match").length;
  const misses = rows.filter(r => r.review.status === "miss").length;
  const passes = rows.filter(r => r.review.status === "pass").length;
  return <details className="border-y border-border py-3" data-testid="sports-outcome-review">
    <summary className="cursor-pointer text-xs font-semibold text-primary">Result review · {displayDate(date)} · {rows.length} winners saved</summary>
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span>{matches} replay matches</span><span>{misses} mismatches</span><span>{passes} passes</span></div>
    <ul className="mt-3 divide-y divide-border text-xs">{rows.map(({row,review}) => <li key={row.id} className="py-3">
      <div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{row.input.away.name} @ {row.input.home.name}</span><span className={review.status === "miss" ? "text-destructive" : "text-primary"}>{review.status === "match" ? "Replay match" : review.status === "pass" ? "Pass" : "Review needed"}</span></div>
      <p className="mt-1 text-muted-foreground">Winner: {row.input[row.winner].name}{row.scores ? ` · ${row.scores.away}–${row.scores.home}` : ""} · {row.source === "scoreboard" ? "Scoreboard final" : "Your correction"}</p>
      <p className="mt-1 text-muted-foreground">{review.forward ? `Original forecast: ${review.forward.pick ? row.input[review.forward.pick].name : "Pass"} · ${review.forward.hit === null ? "Pass" : review.forward.hit ? "Hit" : "Miss"}` : "No saved pregame forecast · retrospective reading only"}</p>
      {review.status !== "match" && <details className="mt-2"><summary className="cursor-pointer text-primary">Deciding layer & missing data</summary><ul className="mt-2 space-y-1 text-muted-foreground">{review.reasons.map((reason,i) => <li key={i}>{reason}</li>)}{review.missing.map(missing => <li key={missing} className="text-destructive">Missing: {missing}</li>)}{!review.reasons.length && <li>No primary directional signal.</li>}</ul></details>}
    </li>)}</ul>
    <p className="mt-2 text-xs text-muted-foreground">Results do not rewrite forecasts. Reading-rule changes await your confirmed method; no weight tuning.</p>
    <p className="mt-1 text-xs text-muted-foreground" role="status">{context?.saveStatus}</p>
  </details>;
}
export function useSportsTrainingInput(input: VoteInput) {
  const { weightProfileOverride, weightMode, personalTrainingThrough, personalTrainingGameIds, ...orderedInput } = input;
  return useMemo(() => orderedInput, [input]);
}
export function useSportsTrainingProfile(): VoteInput["weightProfileOverride"] { return undefined; }
export function WinnerEditor({ id, input, settled, actual, frozen }: { id: string; input: VoteInput; settled: boolean; actual: "home" | "away" | null; frozen?: VoteInput }) {
  const context = useContext(TrainingContext);
  if (!context) return null;
  const correction = context.state.corrections.find(r => r.id === id);
  const selected = correction?.winner;
  return <details className="mt-3 border-t border-border pt-3"><summary className="cursor-pointer text-xs text-primary">CORRECTED GAME WINNER{selected ? ` · ${input[selected].name}` : ""}</summary><p className="mt-2 text-xs text-muted-foreground">{correction?.source === "scoreboard" ? "Final winner saved automatically" : settled ? "Your correction · original forecast unchanged" : "Your recorded pick · not a confirmed result"}</p><div className="flex flex-wrap gap-2 mt-2">{(["away", "home"] as const).map(side => <Button key={side} variant={selected === side ? "default" : "outline"} size="sm" disabled={!context.ready} onClick={() => context.save({ id, league: input.league || "", winner: side, input: frozen ?? input, settled, correctedAt: new Date().toISOString() })}>{input[side].name}</Button>)}{selected && <Button variant="ghost" size="sm" onClick={() => context.remove(id, input.league || "")}>Clear correction</Button>}</div>{settled && actual && selected && actual !== selected && <p className="mt-2 text-xs text-destructive">Your correction differs from the scoreboard final; your correction is retained.</p>}<p role="status" className="text-xs text-muted-foreground mt-2">{context.saveStatus}</p></details>;
}
