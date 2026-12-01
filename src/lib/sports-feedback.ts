import { runVotes, type VoteInput } from "./vote-decode";
export type WinnerCorrection = { id: string; league: string; winner: "home" | "away"; input: VoteInput; correctedAt: string; settled: boolean };
export type SportsFeedback = { corrections: WinnerCorrection[]; leagues: Record<string, Record<string, number>>; report: string; pending?: string[] };
export const EMPTY_FEEDBACK: SportsFeedback = { corrections: [], leagues: {}, report: "" };
export function replaceCorrection(rows: WinnerCorrection[], row: WinnerCorrection): WinnerCorrection[] { return [...rows.filter(r => r.id !== row.id), row]; }
export function acceptImprovedFit(before: boolean[], after: boolean[]): boolean { return before.length === after.length && after.filter(Boolean).length > before.filter(Boolean).length && before.every((hit, i) => !hit || after[i]); }

export type TuningSample = { id: string; input: VoteInput; winner: "home" | "away" };

export function tuneLeagueWeights(params: {
  league: string;
  incumbent: Record<string, number>;
  globalWeights: Record<string, number>;
  allLeagues: Record<string, Record<string, number>>;
  samples: TuningSample[];
  overrides: WinnerCorrection[];
  targetId?: string;
}) {
  // Kept only for old callers; corrections cannot change the order-only engine.
  const target = params.overrides.find(row => row.id === params.targetId) ?? params.overrides[0];
  const primaryNowHit = target ? (() => { const read = runVotes(target.input); return !read.noPlay && read.pick === target.winner; })() : false;
  return { weights: {}, targetFlipped: false, primaryNowHit, gained: 0, total: params.samples.length, report: `${params.league}: order-only system; weight tuning is disabled.` };
}
