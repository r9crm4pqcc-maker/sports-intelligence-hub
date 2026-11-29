import { useCallback } from "react";
import { useSportsDocument } from "./use-sports-document";
import { espnFetch, getLeagueInfo } from "./espn";
import { gradeLocksWithScoreboard, scoreboardRequestsFor, type EspnEvent } from "./sports-auto-grade";
import { lockPick, summarizeLocks, type LockedPick, type Side } from "./sports-pick-lock";

// Stored per signed-in user through the existing training document (no schema change).
const EMPTY: LockedPick[] = [];

export function usePickLocks() {
  const doc = useSportsDocument<LockedPick[]>("training", "pick-locks", EMPTY);
  const locks: LockedPick[] = doc.value ?? EMPTY;

  const lock = useCallback(
    (input: { id: string; league: string; kickoffIso: string; pick: Side; weightsVersion: string }) => {
      if (locks.some(l => l.id === input.id)) throw new Error("This game is already locked");
      const entry = lockPick(input, new Date().toISOString()); // throws after kickoff
      doc.change([...locks, entry]);
    },
    [doc, locks],
  );

  const grade = useCallback(async (): Promise<number> => {
    const urls = scoreboardRequestsFor(locks, league => getLeagueInfo(league).espnPath);
    const events: EspnEvent[] = [];
    for (const url of urls) {
      const res = await espnFetch(url);
      if (!res.ok) continue;
      const body = (await res.json()) as { events?: EspnEvent[] };
      events.push(...(body.events ?? []));
    }
    const graded = gradeLocksWithScoreboard(locks, events);
    const newly = graded.filter((g, i) => g.graded && !locks[i]!.graded).length;
    if (newly > 0) doc.change(graded);
    return newly;
  }, [doc, locks]);

  return { locks, ready: doc.ready, status: doc.status, lock, grade, summary: summarizeLocks(locks) };
}
