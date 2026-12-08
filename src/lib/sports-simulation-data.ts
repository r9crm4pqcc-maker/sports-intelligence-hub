import { espnFetch, getLeagueInfo, type ESPNGame } from "./espn";
import { parseConfirmedStarters, type MatchupStarters } from "./espn-lineups";
import { fetchRotoWireGoaliesForEvent } from "./rotowire-nhl";
import type { MonteCarloStats } from "./monte-carlo";

type Prior = { date: number; home: boolean; won: number; score: number; opponent: string };
export function priorTeamGames(events: any[], teamId: string, cutoff: string): Prior[] {
  const seen = new Set<string>();
  const until = Date.parse(cutoff);
  return events.flatMap(event => {
    const comp = event.competitions?.[0];
    const completed = comp?.status?.type?.completed === true || event.status?.type?.completed === true;
    const date = Date.parse(event.date || comp?.date || "");
    const id = String(event.id || "");
    if (!completed || !Number.isFinite(date) || date >= until || !id || seen.has(id)) return [];
    const rows: any[] = comp?.competitors ?? [];
    const team = rows.find(row => String(row.team?.id ?? row.id) === teamId);
    const other = rows.find(row => String(row.team?.id ?? row.id) !== teamId);
    const value = (row: any) => row?.score?.value ?? row?.score?.displayValue ?? row?.score;
    const teamScore = value(team), opponentScore = value(other);
    if (!team || !other || teamScore == null || teamScore === "" || opponentScore == null || opponentScore === "") return [];
    const score = Number(teamScore), against = Number(opponentScore);
    if (!Number.isFinite(score) || !Number.isFinite(against) || score < 0 || against < 0) return [];
    seen.add(id);
    return [{ date, home: team.homeAway === "home", won: score > against ? 1 : score === against ? 0.5 : 0,
      score, opponent: String(other.team?.id ?? other.id) }];
  }).sort((a, b) => b.date - a.date);
}

export function injuryImpact(rows: any[]): number {
  return rows.reduce((sum, row) => {
    const status = String(row.status?.description ?? row.status ?? "").toLowerCase();
    const weight = /\bout\b|inactive/.test(status) ? 1 : /doubtful/.test(status) ? 0.5 : /questionable/.test(status) ? 0.25 : /probable/.test(status) ? 0.1 : 0;
    return sum + weight;
  }, 0);
}

export function simulationStats(game: ESPNGame, summary: any, homeEvents: any[], awayEvents: any[]): MonteCarloStats {
  const stats: MonteCarloStats = { league: game.league };
  if (game.neutralSite !== undefined) stats.neutralSite = game.neutralSite;
  const priorHome = priorTeamGames(homeEvents, game.homeTeamId ?? "", game.startTime);
  const priorAway = priorTeamGames(awayEvents, game.awayTeamId ?? "", game.startTime);
  const rate = (rows: Prior[]) => rows.length ? rows.reduce((sum, row) => sum + row.won, 0) / rows.length : undefined;
  const recordRate = (record: string) => {
    const parts = record.match(/^\s*(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
    if (!parts) return undefined;
    const w = Number(parts[1]), l = Number(parts[2]), t = Number(parts[3] ?? 0), n = w + l + t;
    return n ? (w + t / 2) / n : undefined;
  };
  for (const side of ["home", "away"] as const) {
    const rows = side === "home" ? priorHome : priorAway;
    // Past games never borrow today's records or injury report.
    const record = side === "home" ? game.homeRecord : game.awayRecord;
    const season = game.status === "pre" && game.recordTiming !== "postgame" ? recordRate(record) : rate(rows);
    if (season !== undefined) stats[`${side}WinRate`] = season;
    if (rows.length >= 10) stats[`${side}Last10`] = rate(rows.slice(0, 10));
    const split = rows.filter(row => row.home === (side === "home"));
    if (split.length >= 3) stats[`${side}Split`] = rate(split);
    const last = rows[0];
    if (last) stats[`${side}RestDays`] = Math.max(0, Math.floor((Date.parse(game.startTime) - last.date) / 86400000) - 1);
    if (rows.length >= 3) {
      const scores = rows.slice(0, 10).map(row => row.score);
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      stats[`${side}ScoringMean`] = mean;
      stats[`${side}ScoringSd`] = Math.sqrt(scores.reduce((sum, value) => sum + (value - mean) ** 2, 0) / scores.length);
    }
    if (game.status === "pre") {
      const block = (summary?.injuries ?? []).find((item: any) => String(item.team?.id) === String(side === "home" ? game.homeTeamId : game.awayTeamId));
      if (block && Array.isArray(block.injuries)) stats[`${side}InjuryImpact`] = injuryImpact(block.injuries);
    }
    if (game.status === "pre") {
      const ml = Number(String(side === "home" ? game.odds.moneylineHome ?? "" : game.odds.moneylineAway ?? "").replace(/[^\d.+-]/g, ""));
      if (Number.isFinite(ml) && ml !== 0) stats[`${side}Implied`] = ml > 0 ? 100 / (ml + 100) : -ml / (-ml + 100);
    }
  }
  const h2h = priorHome.filter(row => row.opponent === game.awayTeamId);
  if (h2h.length) stats.homeH2H = rate(h2h);
  return stats;
}

export type SimulationEvidence = { stats: MonteCarloStats; starters: MatchupStarters; sourceUrl: string; observedAt: string };
const cache = new Map<string, Promise<SimulationEvidence>>();
export function fetchSimulationEvidence(game: ESPNGame): Promise<SimulationEvidence> {
  const key = JSON.stringify([game.id, game.league, game.startTime, game.status, game.homeRecord, game.awayRecord, game.odds, Math.floor(Date.now() / 300000)]);
  const existing = cache.get(key);
  if (existing) return existing;
  const cfg = getLeagueInfo(game.league);
  const base = `https://site.api.espn.com/apis/site/v2/sports/${cfg.espnPath}`;
  const sourceUrl = `${base}/summary?event=${encodeURIComponent(game.id)}`;
  const json = async (url: string) => { try { const r = await espnFetch(url); return r.ok ? await r.json() : null; } catch { return null; } };
  const year = new Date(game.startTime).getUTCFullYear();
  const job = Promise.all([
    json(sourceUrl),
    game.homeTeamId ? json(`${base}/teams/${game.homeTeamId}/schedule?season=${year}`) : Promise.resolve(null),
    game.awayTeamId ? json(`${base}/teams/${game.awayTeamId}/schedule?season=${year}`) : Promise.resolve(null),
    game.league === "NHL" ? fetchRotoWireGoaliesForEvent({ gameDate: game.startTime, statusState: game.status, awayAbbr: game.awayAbbr, homeAbbr: game.homeAbbr }).catch(() => null) : Promise.resolve(null),
  ]).then(([summary, homeSchedule, awaySchedule, goalies]) => ({
    stats: simulationStats(game, summary, homeSchedule?.events ?? [], awaySchedule?.events ?? []),
    starters: parseConfirmedStarters(summary, game.league, game.homeTeamId, game.awayTeamId, goalies), sourceUrl,
    observedAt: new Date().toISOString(),
  }));
  cache.set(key, job);
  if (cache.size > 200) { const oldest = cache.keys().next().value; if (oldest) cache.delete(oldest); }
  return job;
}