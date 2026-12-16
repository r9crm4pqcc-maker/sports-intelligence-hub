import { runVotes, signRelation, type VotePerson } from "./vote-decode";
import { chartKey, dayRel } from "./sports-compat-chart";
import { dateTuple, getLearnedTeamMeta, getLearnedPeopleForTeam, type SportsCatalogRecord } from "./sports-catalog";

export interface FutureRead { name: string; lp: number | null; sign: string | null; day: number | null; harmony: number; coachHarmony: number; luckyMatches: number; fade: boolean; reasons: string[]; missing: string[] }
/** Title-specific scanner, not season win odds. Rank lexicographically; no learned weights. */
export function scanFutures(catalog: SportsCatalogRecord[], league: string, date: string): FutureRead[] {
  const championship = dateTuple(date);
  if (!championship) return [];
  const [year, month, day] = championship;
  return catalog.filter(t => t.kind === "team" && t.competition === league).map(t => {
    const meta = getLearnedTeamMeta(t.name, catalog, league);
    const people: VotePerson[] = getLearnedPeopleForTeam(t.name, catalog).map(p => ({ name: p.name, role: p.roles[0] ?? "player", dob: p.date ?? undefined, customLuckyNumber: p.customLuckyNumber }));
    const vote = runVotes({ year, month, day, league, home: { name: t.name, customLuckyNumber: t.customLuckyNumber, founded: meta?.founded, people }, away: { name: t.name, founded: meta?.founded, people: [] } });
    const lp = chartKey(vote.reads.home.lp), ud = chartKey(vote.universalDay);
    const starterRoles = league === "NFL" || /Football/.test(league) ? ["quarterback"] : league === "NHL" ? ["goalie"] : league === "MLB" ? ["pitcher"] : ["player"];
    const starter = vote.entities.find(p => p.side === "home" && starterRoles.includes(p.role) && p.lp);
    const coach = vote.entities.find(p => p.side === "home" && /^(coach|manager)$/.test(p.role) && p.lp);
    const reasons: string[] = [];
    if (lp === 9) reasons.push("User title rule: team Life Path 9 championship fade.");
    if (vote.reads.home.enemyYear) reasons.push(`User title rule: franchise enemy year (${vote.yearSign}).`);
    if (starter && chartKey(starter.lp) === 9) reasons.push("User title rule: key player Life Path 9 championship fade.");
    if (starter?.yearSign && signRelation(starter.yearSign, vote.yearSign) === "enemy") reasons.push("User title rule: key player enemy-year title fade.");
    const luckyMatches = vote.entities.filter(p => p.side === "home" && p.lucky === day).length;
    if (luckyMatches) reasons.push(`Lucky-number date match: ${luckyMatches}; final tiebreak only, not title odds.`);
    const missing: string[] = [];
    if (lp == null) missing.push("Founding date");
    if (!starter) missing.push("Dated championship starter/key player");
    if (!coach) missing.push("Coach birthday");
    return { name: t.name, lp, sign: vote.reads.home.sign ?? null, day: ud, harmony: dayRel(lp, ud), coachHarmony: dayRel(chartKey(coach?.lp), ud), fade: reasons.some(r => r.startsWith("User title rule")), luckyMatches, reasons, missing };
  }).sort((a, b) => Number(a.fade) - Number(b.fade) || b.harmony - a.harmony || b.coachHarmony - a.coachHarmony || a.missing.length - b.missing.length || b.luckyMatches - a.luckyMatches || a.name.localeCompare(b.name));
}
