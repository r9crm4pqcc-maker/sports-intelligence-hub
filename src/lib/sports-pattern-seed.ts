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
    const hour = typeof item.input.hour === "number" ? item.input.hour : null;
    const codes = gameCodes(vote, hour, league);
    if (codes.ud == null) continue;
    const memory = buildPatternMemory(rows, league, item.date);
    const cascade = runCascade(vote, { homeName: item.game.homeTeam, awayName: item.game.awayTeam, neutralSite: item.input.neutralSite ?? false, league, memory, kickoffHour: hour });
    const winner = home === away ? "tie" : home > away ? "home" : "away";
    if (winner !== "tie") { graded += 1; if (cascade.pick === winner) hits += 1; }
    rows.push({ id: `${league}|${item.id}`, league, date: item.date, ud: codes.ud, home: codes.home, away: codes.away, winner, total: home + away, pick: cascade.pick, decider: cascade.decider });
  }
  return { rows, graded, hits };
}

type GamesFile = { games: SeasonGame[] };
type DaysFile = { days: { rows: (SeasonGame & { league: string })[] }[] };

let cached: Promise<Map<string, SeedReplay>> | null = null;
/** Finished games on file, replayed per league. Loaded once per session, off the first paint. */
export function loadPatternSeeds(): Promise<Map<string, SeedReplay>> {
  cached ??= Promise.all([import("./nfl-season-2026.json"), import("./sports-backtest-history.json")]).then(([season, history]) => {
    const byLeague = new Map<string, SeasonGame[]>();
    const seen = new Set<string>();
    const add = (league: string, game: SeasonGame) => {
      const key = `${league}|${game.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      const list = byLeague.get(league) ?? [];
      list.push(game);
      byLeague.set(league, list);
    };
    for (const game of ((season.default ?? season) as unknown as GamesFile).games) add("NFL", game);
    for (const day of ((history.default ?? history) as unknown as DaysFile).days) for (const row of day.rows) add(row.league, row);
    const out = new Map<string, SeedReplay>();
    for (const [league, games] of byLeague) out.set(league, replaySeason(games, league));
    return out;
  });
  return cached;
}

export function loadNflSeed(): Promise<SeedReplay> {
  return loadPatternSeeds().then((seeds) => seeds.get("NFL") ?? { rows: [], graded: 0, hits: 0 });
}
