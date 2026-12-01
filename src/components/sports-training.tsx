import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { Button } from "./ui/button";
import { useSportsDocument } from "@/lib/use-sports-document";
import { EMPTY_FEEDBACK, replaceCorrection, type SportsFeedback, type WinnerCorrection } from "@/lib/sports-feedback";
import type { VoteInput } from "@/lib/vote-decode";
const TrainingContext = createContext<{ state: SportsFeedback; save: (row: WinnerCorrection) => void; remove: (id: string, league: string) => void; ready: boolean; status: string; saveStatus: string } | null>(null);
export function SportsTrainingProvider({ children }: { children: ReactNode }) {
  const document = useSportsDocument<SportsFeedback>("training", "sports", EMPTY_FEEDBACK);
  const save = (row: WinnerCorrection) => document.change({ ...document.value, corrections: replaceCorrection(document.value.corrections, row), leagues: {}, pending: [], report: "Correction saved. Sports picks follow the fixed layer order." });
  const remove = (id: string) => document.change({ ...document.value, corrections: document.value.corrections.filter(r => r.id !== id), leagues: {}, pending: [], report: "Correction removed." });
  return <TrainingContext.Provider value={{ state: document.value, save, remove, ready: document.ready, status: "Order-only system · no weight tuning", saveStatus: document.status }}>{children}</TrainingContext.Provider>;
}
export function useSportsTrainingInput(input: VoteInput) {
  const { weightProfileOverride, weightMode, personalTrainingThrough, personalTrainingGameIds, ...orderedInput } = input;
  return useMemo(() => orderedInput, [input]);
}
export function useSportsTrainingProfile(): VoteInput["weightProfileOverride"] { return undefined; }
export function WinnerEditor({ id, input, settled, actual, frozen }: { id: string; input: VoteInput; settled: boolean; actual: "home" | "away" | null; frozen?: VoteInput }) {
  const context = useContext(TrainingContext);
  const recorded = context?.state.corrections.some(r => r.id === id);
  useEffect(() => { if (context?.ready && settled && actual && frozen && !recorded) context.save({ id, input: frozen, league: input.league || "", winner: actual, settled: true, correctedAt: new Date().toISOString() }); }, [context?.ready, settled, actual, !!frozen, recorded]);
  if (!context) return null;
  const selected = context.state.corrections.find(r => r.id === id)?.winner;
  return <details className="mt-3 border-t border-border pt-3"><summary className="cursor-pointer text-xs text-primary">CORRECTED GAME WINNER{selected ? ` · ${input[selected].name}` : ""}</summary><p className="mt-2 text-xs text-muted-foreground">{settled ? "Correct winner · does not rewrite the original forecast" : "Your recorded pick · not a confirmed result"}</p><div className="flex flex-wrap gap-2 mt-2">{(["away", "home"] as const).map(side => <Button key={side} variant={selected === side ? "default" : "outline"} size="sm" disabled={!context.ready} onClick={() => context.save({ id, league: input.league || "", winner: side, input: { ...input, weightProfileOverride: undefined }, settled, correctedAt: new Date().toISOString() })}>{input[side].name}</Button>)}{selected && <Button variant="ghost" size="sm" onClick={() => context.remove(id, input.league || "")}>Clear correction</Button>}</div><p role="status" className="text-xs text-muted-foreground mt-2">{context.status}</p><p className="text-xs text-muted-foreground mt-1">{context.saveStatus}</p></details>;
}
