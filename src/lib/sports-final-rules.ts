import type { EntityProfile, VoteResult } from "./vote-decode";
import { chartKey, dayRel } from "./sports-compat-chart";

/** User-defined adjacent-master jersey codes; not a medical or statistical claim. */
export function jerseyAlchemy(jersey: string | number | undefined): number | null {
  if (jersey == null || !/^\d+$/.test(String(jersey).trim())) return null;
  const n = Number(jersey);
  if (!Number.isSafeInteger(n) || n < 0) return null;
  if (n === 12) return 11;
  if (n === 23) return 22;
  if (n === 34) return 33;
  let result = n;
  while (result > 9 && ![11, 22, 33].includes(result)) result = [...String(result)].reduce((s, d) => s + Number(d), 0);
  return result === 2 && n !== 2 ? 11 : result;
}

/** Calendar day reduced the house way: 11, 22 and 33 stay whole and a compound 2 is 11. */
export function dayRoot(day: number): number {
  let result = day;
  while (result > 9 && ![11, 22, 33].includes(result)) result = [...String(result)].reduce((s, d) => s + Number(d), 0);
  return result === 2 && day !== 2 ? 11 : result;
}

/** User day-mirror rule: 2 when the jersey is the calendar day itself, 1 when it reduces to the day's root, else 0. */
export function calendarMirror(jersey: string | number | undefined, calendarDay: number | null | undefined): 0 | 1 | 2 {
  if (jersey == null || calendarDay == null || !/^\d+$/.test(String(jersey).trim())) return 0;
  const n = Number(jersey);
  if (n === calendarDay) return 2;
  return jerseyAlchemy(n) === dayRoot(calendarDay) ? 1 : 0;
}

/** Names on one side whose lucky number is the calendar day itself. */
export function luckyOnDay(people: EntityProfile[], calendarDay: number | null | undefined): string[] {
  return calendarDay == null ? [] : people.filter((p) => p.lucky === calendarDay).map((p) => p.name);
}

export interface PositionInjury { name: string; position: string; status: string }
export function sevenDayInjuryCount(ud: number | null, injuries: PositionInjury[]): number {
  if (ud !== 7) return 0;
  const positions = new Set(["OL", "OT", "OG", "C", "G", "T", "LT", "RT", "LG", "RG", "DB", "CB", "S", "FS", "SS"]);
  const seen = new Set<string>();
  for (const injury of injuries) if (/^out$/i.test(injury.status) && positions.has(injury.position.toUpperCase()) && injury.name.trim()) seen.add(injury.name.trim().toLowerCase());
  return seen.size;
}

/** Mirror means the same known team Life Path; a warning, not a calibrated draw probability. */
export function soccerMirrorWarning(league: string, vote: VoteResult): boolean {
  const soccer = /soccer|premier|liga|serie|bundesliga|mls|ucl|uefa/i.test(league);
  const h = chartKey(vote.reads.home.lp), a = chartKey(vote.reads.away.lp);
  return soccer && h != null && h === a;
}

/** Read the supplied usage order only; never substitute roster order for usage. */
export function collegeUsageRead(people: EntityProfile[], names: string[], ud: number | null): { fit: number | null; missing: string[] } {
  const top = [...new Set(names)].slice(0, 2);
  const dated = top.map(name => people.find(p => p.name === name && p.lp));
  const missing = top.filter((_, i) => !dated[i]);
  if (top.length < 2 || missing.length) return { fit: null, missing };
  return { fit: dated.reduce((s, p) => s + dayRel(chartKey(p?.lp), ud), 0), missing: [] };
}

export function parsePositionInjuries(payload: unknown): Record<string, PositionInjury[]> {
  const data = payload as { injuries?: { displayName?: string; team?: { displayName?: string }; injuries?: { status?: string; athlete?: { displayName?: string; position?: { abbreviation?: string } } }[] }[] };
  const out: Record<string, PositionInjury[]> = {};
  for (const team of data?.injuries ?? []) {
    const name = team.displayName || team.team?.displayName;
    if (!name) continue;
    out[name] = (team.injuries ?? []).map(p => ({ name: p.athlete?.displayName ?? "", position: p.athlete?.position?.abbreviation ?? "", status: p.status ?? "" }));
  }
  return out;
}
