// Locks a pick before kickoff, then grades it once the final winner is known.
// A pick made at or after kickoff is refused, so it can never be scored as a fair forecast.
import { gradeWinner, type GradeSummary } from "./sports-grader";

export type Side = "home" | "away";
export type LockedPick = {
  id: string;
  league: string;
  kickoffIso: string;
  pick: Side;
  lockedAtIso: string;
  weightsVersion: string;
  graded: boolean;
  correct: boolean | null;
};

/** Lock a pick. Throws if the lock time is at or after kickoff, or the kickoff time is invalid. */
export function lockPick(
  input: { id: string; league: string; kickoffIso: string; pick: Side; weightsVersion: string },
  nowIso: string,
): LockedPick {
  const kickoff = Date.parse(input.kickoffIso);
  const now = Date.parse(nowIso);
  if (!Number.isFinite(kickoff)) throw new Error("Invalid kickoff time");
  if (!Number.isFinite(now)) throw new Error("Invalid lock time");
  if (now >= kickoff) throw new Error("Kickoff has passed; the pick cannot be locked");
  return {
    id: input.id,
    league: input.league,
    kickoffIso: input.kickoffIso,
    pick: input.pick,
    lockedAtIso: nowIso,
    weightsVersion: input.weightsVersion,
    graded: false,
    correct: null,
  };
}

/** Grade a locked pick against the final winner. Draws and unfinished games stay ungraded. */
export function gradeLockedPick(lock: LockedPick, actual: Side | "draw" | null): LockedPick {
  if (actual !== "home" && actual !== "away") return lock;
  return { ...lock, graded: true, correct: lock.pick === actual };
}

/** Summarize graded locks, using the same counting rules as the winner grader. */
export function summarizeLocks(locks: LockedPick[]): GradeSummary {
  return gradeWinner(
    locks.map(l => ({
      id: l.id,
      league: l.league,
      date: l.kickoffIso.slice(0, 10),
      pick: l.pick,
      actual: l.graded ? (l.correct ? l.pick : (l.pick === "home" ? "away" : "home")) : null,
    })),
  );
}
