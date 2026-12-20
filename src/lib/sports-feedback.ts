import { runCascade } from "./sports-cascade";
import { runVotes, type VoteInput } from "./vote-decode";
import type { ESPNGame } from "./espn";
import { resolveSportsOrder } from "./sports-layer-policy";
export type WinnerCorrection = { id: string; league: string; winner: "home" | "away"; input: VoteInput; correctedAt: string; settled: boolean; source?: "manual" | "scoreboard"; scores?: { home: number; away: number }; forecast?: { pick: "home" | "away" | null; capturedAt: string } };
export type ResultObservation = { game: ESPNGame; input: VoteInput; forecast?: WinnerCorrection["forecast"] };
export type SportsFeedback = { corrections: WinnerCorrection[]; leagues: Record<string, Record<string, number>>; report: string; pending?: string[] };
export const EMPTY_FEEDBACK: SportsFeedback = { corrections: [], leagues: {}, report: "" };
export function replaceCorrection(rows: WinnerCorrection[], row: WinnerCorrection): WinnerCorrection[] { return [...rows.filter(r => r.id !== row.id), row]; }
export function acceptImprovedFit(before: boolean[], after: boolean[]): boolean { return before.length === after.length && after.filter(Boolean).length > before.filter(Boolean).length && before.every((hit, i) => !hit || after[i]); }

/** Only a completed, valid two-way outcome is a corrected winner. */
export function finalGameWinner(game: Pick<ESPNGame, "status" | "homeScore" | "awayScore">): "home" | "away" | null {
  if (game.status !== "post" || !game.homeScore.trim() || !game.awayScore.trim()) return null;
  const home = Number(game.homeScore), away = Number(game.awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away) || home < 0 || away < 0 || home === away) return null;
  return home > away ? "home" : "away";
}

/** Batch ingestion prevents simultaneous cards from dropping each other's results. */
export function recordFinalWinners(rows: WinnerCorrection[], observations: ResultObservation[], observedAt: string): WinnerCorrection[] {
  let next = rows;
  for (const { game, input, forecast } of observations) {
    const winner = finalGameWinner(game);
    if (!winner || input.home.name !== game.homeTeam || input.away.name !== game.awayTeam) continue;
    const id = `${game.league}:${game.id}`, existing = next.find(row => row.id === id);
    // A user's settled correction always wins over an automatic feed.
    if (existing?.settled && existing.source !== "scoreboard") continue;
    const scores = { home: Number(game.homeScore), away: Number(game.awayScore) };
    const reviewInput = existing?.forecast ? existing.input : input;
    if (existing?.settled && existing.winner === winner && existing.scores?.home === scores.home && existing.scores.away === scores.away && JSON.stringify(existing.input) === JSON.stringify(reviewInput)) continue;
    next = replaceCorrection(next, { id, league: game.league, winner, input: reviewInput, settled: true, source: "scoreboard", scores, correctedAt: observedAt, ...((existing?.forecast ?? forecast) ? { forecast: existing?.forecast ?? forecast } : {}) });
  }
  return next;
}

/** Explain the first deciding tier; outcomes never mutate the reading or its order. */
export function reviewWinnerCorrection(row: WinnerCorrection) {
  const read = runVotes(row.input), ordered = resolveSportsOrder(read.votes);
  // The ordered cascade always names a side, so a settled game is a match or a miss, never a pass.
  const pick: "home" | "away" | null = runCascade(read, { homeName: row.input.home.name, awayName: row.input.away.name, neutralSite: row.input.neutralSite ?? false, league: row.input.league ?? null, kickoffHour: typeof row.input.hour === "number" ? row.input.hour : null }).pick;
  const status = !row.settled ? "pending" : pick === null ? "pass" : pick === row.winner ? "match" : "miss";
  return { status, pick, priority: ordered.priority, conflict: ordered.conflict,
    reasons: read.votes.filter(v => v.priority === ordered.priority).map(v => v.reason),
    missing: read.audit.missingInputs,
    forward: row.forecast ? { pick: row.forecast.pick, capturedAt: row.forecast.capturedAt, hit: row.forecast.pick === null ? null : row.forecast.pick === row.winner } : null };
}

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
