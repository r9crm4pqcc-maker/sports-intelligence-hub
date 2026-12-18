import { espnFetch } from "./espn";
import { normalizeSportsName } from "./sports-catalog";
export type Touchdown = { name: string; yards: number; teamId: string };
export type Opportunity = { name: string; teamId: string };
export type TDGame = { id: string; date: string; teamIds: string[]; touchdowns: Touchdown[]; opportunities: Opportunity[]; playCoverage: boolean };
export type TDDepth = { games: number; touchdowns: number; scoredGames: number; multiGames: number; bands: Record<string, number>; redZone: number | null; redZoneTeam: number | null; redZoneGames: number; modelAny: number | null; modelMulti: number | null; sources: string[]; unavailable: number; };
/** Scorer is the receiver or runner, never the quarterback who threw a TD. */
export function parseTouchdowns(data: any): Touchdown[] {
  const seen = new Set<string>(), result: Touchdown[] = [];
  for (const p of data?.scoringPlays ?? []) {
    if (p.scoringType?.name !== "touchdown" || !/rushing touchdown|passing touchdown|receiving touchdown/i.test(p.type?.text ?? "")) continue;
    if (seen.has(String(p.id))) continue; seen.add(String(p.id));
    const m = String(p.text ?? "").match(/^(.+?)\s+(\d+)\s+Y(?:d|ards?)\s+(?:Rush|pass|Pass|reception)/i);
    if (m && p.team?.id) result.push({ name: m[1]!.trim(), yards: Number(m[2]), teamId: String(p.team.id) });
  }
  return result;
}
function playName(text: string): string | null {
  if (/no play|two.point|2.point/i.test(text)) return null;
  const target = text.match(/pass (?:short |deep )?(?:left |right |middle )?(?:to |intended for )([A-Za-zÀ-ž'.-]+(?:\s+[A-Za-zÀ-ž'.-]+)*?)(?= for | incomplete| INTERCEPTED|,|\(|$)/i)
    ?? text.match(/pass incomplete (?:short |deep )?(?:left |right |middle )?(?:to |intended for )([A-Za-zÀ-ž'.-]+(?:\s+[A-Za-zÀ-ž'.-]+)*?)(?=,|\(|$)/i);
  if (target) return target[1]!.trim();
  const rush = text.match(/^([A-Za-zÀ-ž'.-]+)\s+(?:left|right|up the middle)\b/i);
  return rush?.[1] ?? null;
}
export function parseTDGame(data: any, id: string, date: string): TDGame | null {
  const competition = data?.header?.competitions?.[0];
  if (!competition?.status?.type?.completed || !Array.isArray(data.scoringPlays)) return null;
  const drives = data.drives?.previous;
  const opportunities: Opportunity[] = [], seen = new Set<string>();
  let plays = 0;
  for (const drive of Array.isArray(drives) ? drives : []) for (const p of drive.plays ?? []) {
    if (seen.has(String(p.id))) continue; seen.add(String(p.id)); plays++;
    if (p.start?.yardsToEndzone == null || p.start.yardsToEndzone > 20 || p.start.down < 1 || /no play/i.test(p.text ?? "") || p.isPenalty) continue;
    const name = playName(p.text ?? "");
    if (name && drive.team?.id) opportunities.push({ name, teamId: String(drive.team.id) });
  }
  return { id, date, teamIds: (competition.competitors ?? []).map((c: any) => String(c.id ?? c.team?.id)), touchdowns: parseTouchdowns(data), opportunities, playCoverage: plays > 0 };
}
/** ESPN play-by-play initials are matched only when unambiguous on this roster. */
export function samePlayer(a: string, b: string, roster: string[]): boolean {
  if (normalizeSportsName(a) === normalizeSportsName(b)) return true;
  const short = (s: string) => { const parts = normalizeSportsName(s).split(" "); return `${parts[0]?.[0]} ${parts.slice(1).join(" ")}`; };
  return short(a) === short(b) && roster.filter(n => short(n) === short(b)).length === 1;
}
export function touchdownDepth(games: TDGame[], name: string, teamId: string, roster: string[], before: string, unavailable = 0): TDDepth {
  const completed = games.filter(g => g.teamIds.includes(teamId) && Date.parse(g.date) < Date.parse(before));
  const bands: Record<string, number> = { "1–5 yd": 0, "6–10 yd": 0, "11–20 yd": 0, "21+ yd": 0 };
  let touchdowns = 0, scoredGames = 0, multiGames = 0, redZone = 0, redZoneTeam = 0;
  for (const g of completed) {
    const tds = g.touchdowns.filter(t => t.teamId === teamId && samePlayer(t.name, name, roster));
    touchdowns += tds.length; if (tds.length) scoredGames++; if (tds.length >= 2) multiGames++;
    for (const t of tds) bands[t.yards <= 5 ? "1–5 yd" : t.yards <= 10 ? "6–10 yd" : t.yards <= 20 ? "11–20 yd" : "21+ yd"]!++;
    if (g.playCoverage) { const opportunities = g.opportunities.filter(p => p.teamId === teamId); redZoneTeam += opportunities.length; redZone += opportunities.filter(p => samePlayer(p.name, name, roster)).length; }
  }
  const n = completed.length, lambda = n ? touchdowns / n : 0;
  // Descriptive Poisson assumption only. No calibrated future probability is claimed.
  return { games: n, touchdowns, scoredGames, multiGames, bands, redZone: completed.some(g => g.playCoverage) ? redZone : null, redZoneTeam: completed.some(g => g.playCoverage) ? redZoneTeam : null, redZoneGames: completed.filter(g => g.playCoverage).length, modelAny: n >= 5 ? 1 - Math.exp(-lambda) : null, modelMulti: n >= 5 ? 1 - Math.exp(-lambda) * (1 + lambda) : null, sources: completed.map(g => `https://www.espn.com/nfl/playbyplay/_/gameId/${g.id}`), unavailable };
}
export async function loadTouchdownHistory(teamId: string, season: number, before: string, cancelled: () => boolean): Promise<{ games: TDGame[]; unavailable: number }> {
  const response = await espnFetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${encodeURIComponent(teamId)}/schedule?season=${season}`);
  if (!response.ok) throw new Error("Touchdown schedule unavailable");
  const data = await response.json();
  if (!Array.isArray(data.events)) throw new Error("Invalid touchdown schedule");
  const events = data.events.filter((e: any) => Date.parse(e.date) < Date.parse(before) && e.competitions?.[0]?.status?.type?.completed).sort((a: any, b: any) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 6);
  const games: TDGame[] = []; let unavailable = 0;
  for (const event of events) {
    if (cancelled()) break;
    try { const r = await espnFetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${encodeURIComponent(event.id)}`); if (!r.ok) throw new Error(); const game = parseTDGame(await r.json(), String(event.id), event.date); if (!game) throw new Error(); games.push(game); } catch { unavailable++; }
  }
  return { games, unavailable };
}
