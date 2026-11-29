// Grades locked picks against ESPN scoreboard events.
// A lock's id must be the ESPN event id. Unfinished events and events missing from the feed stay ungraded.
import { gradeLockedPick, type LockedPick, type Side } from "./sports-pick-lock";

export type EspnCompetitor = { homeAway?: "home" | "away"; winner?: boolean; score?: string | number };
export type EspnEvent = {
  id: string;
  status?: { type?: { completed?: boolean } };
  competitions?: { competitors?: EspnCompetitor[] }[];
};

/** Final winner from an ESPN event: "home", "away", "draw", or null if the game isn't final. */
export function finalWinnerFromEvent(event: EspnEvent): Side | "draw" | null {
  if (event.status?.type?.completed !== true) return null;
  const competitors = event.competitions?.[0]?.competitors ?? [];
  const home = competitors.find(c => c.homeAway === "home");
  const away = competitors.find(c => c.homeAway === "away");
  if (!home || !away) return null;
  if (home.winner === true) return "home";
  if (away.winner === true) return "away";
  // Final with no winner flag: call it a draw only when the scores are equal.
  const hs = Number(home.score), as = Number(away.score);
  if (Number.isFinite(hs) && Number.isFinite(as) && hs === as) return "draw";
  return null;
}

/** Grade every lock whose event is final in the feed. Other locks are returned unchanged. */
export function gradeLocksWithScoreboard(locks: LockedPick[], events: EspnEvent[]): LockedPick[] {
  const byId = new Map(events.map(e => [String(e.id), e] as const));
  return locks.map(lock => {
    const event = byId.get(lock.id);
    if (!event) return lock;
    return gradeLockedPick(lock, finalWinnerFromEvent(event));
  });
}

/** ESPN scoreboard URL for one league path (e.g. "basketball/nba") and one date (YYYYMMDD). */
export function scoreboardUrl(espnPath: string, yyyymmdd: string): string {
  return `https://site.api.espn.com/apis/site/v2/sports/${espnPath}/scoreboard?dates=${yyyymmdd}&limit=1000`;
}
