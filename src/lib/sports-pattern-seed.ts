// Seeds the NFL pattern memory from the stored 2026 season. Each game is read walk-forward:
// the memory behind a game's pick only holds games dated before it, so no result grades itself.
import { gameCodes, runCascade } from "./sports-cascade";
import { buildPatternMemory, type LedgerRow } from "./sports-patterns";
import { runVotes, type VoteInput, type VoteResult } from "./vote-decode";

interface SeasonGame {
  date: string;
  id: string;
  game: { homeScore: string; awayScore: string; homeTeam: string; awayTeam: string };
  input: VoteInput;
}

export interface SeedReplay {
  rows: LedgerRow[];
  graded: number;
  hits: number;
}

export function replaySeason(games: SeasonGame[], league = "NFL"): SeedReplay {
  const sorted = [...games].sort((a, b) => a.date.localeCompare(b.date));
  const rows: LedgerRow[] = [];
  let graded = 0;
  let hits = 0;
  for (const item of sorted) {
    const home = Number(item.game.homeScore), away = Number(item.game.awayScore);
    if (!Number.isFinite(home) || !Number.isFinite(away) || item.game.homeScore === "" || item.game.awayScore === "") continue;
    let vote: VoteResult;
    try { vote = runVotes(item.input); } catch { continue; }
    const codes = gameCodes(vote);
    if (codes.ud == null) continue;
    const memory = buildPatternMemory(rows, league, item.date);
    const cascade = runCascade(vote, { homeName: item.game.homeTeam, awayName: item.game.awayTeam, neutralSite: item.input.neutralSite ?? false, memory });
    const winner = home === away ? "tie" : home > away ? "home" : "away";
    if (winner !== "tie") { graded += 1; if (cascade.pick === winner) hits += 1; }
    rows.push({ id: `${league}|${item.id}`, league, date: item.date, ud: codes.ud, home: codes.home, away: codes.away, winner, total: home + away, pick: cascade.pick, decider: cascade.decider });
  }
  return { rows, graded, hits };
}

let cached: Promise<SeedReplay> | null = null;
/** Loaded once per session, off the first paint. */
export function loadNflSeed(): Promise<SeedReplay> {
  cached ??= import("./nfl-season-2026.json").then((mod) => replaySeason(((mod.default ?? mod) as { games: SeasonGame[] }).games));
  return cached;
}
