import { espnFetch, getLeagueInfo, type ESPNGame } from "./espn";
import { buildSportsInput } from "./sports-matchup";
import { normalizeSportsName, dateTuple, type SportsCatalogRecord } from "./sports-catalog";
import { runVotes, type VoteInput, type VotePerson } from "./vote-decode";
import { readEntity, show } from "./full-decode";
import { decodeLearnedGematria } from "./learned-screenshot-signals";
import { sourceAgeCaution } from "./personal-cue-guidance";

const SITE = "https://site.api.espn.com/apis/site/v2/sports";
const cache = new Map<string, { expires: number; athletes: RosterAthlete[] }>();
export type RosterAthlete = {
  id: string; name: string; position: string; jersey?: string; dob?: string;
  sourceUrl?: string; status?: string; teamId: string; teamName: string; teamAbbr: string;
  opponentName: string; opponentAbbr: string; gameId: string; league: string; isHome: boolean;
};
export type ScoredPlayerProp = RosterAthlete & {
  score: number; alignment: string; lifePathLabel: string; personalDayLabel: string;
  propCalls: string[]; signals: { label: string; delta: number }[];
  input: VoteInput; ageCaution: string | null;
};
export function propCalloutsForPlayer(league: string, position: string): string[] {
  const pos = position.toUpperCase(), lg = league.toUpperCase();
  if (lg === "NFL" || lg === "COLLEGE FOOTBALL") {
    if (pos === "QB") return ["250+ passing yards", "2+ passing TDs"];
    if (["RB", "FB"].includes(pos)) return ["Anytime touchdown", "75+ rushing yards"];
    if (["WR", "TE"].includes(pos)) return ["Anytime touchdown", "65+ receiving yards"];
    return [];
  }
  if (["NBA", "WNBA", "COLLEGE BASKETBALL"].includes(lg)) {
    if (["PG", "G"].includes(pos)) return ["30+ points", "7+ assists"];
    if (["PF", "C"].includes(pos)) return ["30+ points", "10+ rebounds"];
    return ["30+ points", "3+ threes"];
  }
  if (lg === "MLB") return ["P", "SP", "RP"].includes(pos) ? ["6+ strikeouts"] : ["Home run", "2+ total bases"];
  if (lg === "NHL") return pos === "G" ? ["28+ saves"] : ["Anytime goal", "1+ assist"];
  if (lg === "UFC") return [];
  return ["GK", "G"].includes(pos) ? ["4+ saves", "Clean sheet"] : ["Anytime goal", "1+ assist"];
}
export function playerInput(athlete: RosterAthlete, baseline: VoteInput): VoteInput {
  const side = athlete.isHome ? "home" : "away";
  const person: VotePerson = { name: athlete.name, role: athlete.position === "QB" ? "quarterback" : /^(SP|RP|P)$/.test(athlete.position) && athlete.league === "MLB" ? "pitcher" : athlete.position === "G" && athlete.league === "NHL" ? "goalie" : "player", dob: athlete.dob, jersey: athlete.jersey, dateSourceUrl: athlete.sourceUrl };
  return { ...baseline, [side]: { ...baseline[side], people: [...baseline[side].people, person], gematriaPeople: [person] } };
}
// Isolate the athlete's contribution using the SAME production scorer and active weights.
// Team/venue context is held constant; no invented prop probabilities or stat projections.
export function scorePlayerForGameDay(athlete: RosterAthlete, baseline: VoteInput): ScoredPlayerProp | null {
  const dob = dateTuple(athlete.dob);
  if (!dob) return null;
  const side = athlete.isHome ? "home" : "away", other = side === "home" ? "away" : "home";
  const input = playerInput(athlete, baseline);
  const before = runVotes(baseline), after = runVotes(input);
  const score = (after[side] - after[other]) - (before[side] - before[other]);
  const old = new Map(before.votes.map(v => [v.eventKey, v.weight]));
  const signals = after.votes.filter(v => !v.reason.startsWith("Tiebreaker:")).flatMap(v => {
    const delta = (v.weight - (old.get(v.eventKey) ?? 0)) * (v.side === side ? 1 : -1);
    return Math.abs(delta) > 0.00001 ? [{ label: v.reason, delta }] : [];
  });
  const read = readEntity(dob, [input.year, input.month, input.day], input.hour ?? null, false, true);
  return { ...athlete, score, alignment: score > 0 ? "Aligned" : score < 0 ? "Caution" : "Mixed", lifePathLabel: show(read.lp), personalDayLabel: show(read.pd), propCalls: propCalloutsForPlayer(athlete.league, athlete.position), signals, input, ageCaution: sourceAgeCaution(athlete.dob ?? "", `${input.year}-${String(input.month).padStart(2,"0")}-${String(input.day).padStart(2,"0")}`) };
}
export function playerGematria(player: ScoredPlayerProp) {
  const decode = decodeLearnedGematria(player.input);
  return player.isHome ? decode.home : decode.away;
}
async function fetchRoster(league: string, game: ESPNGame, isHome: boolean, year: number): Promise<RosterAthlete[]> {
  const info = getLeagueInfo(league), teamId = isHome ? game.homeTeamId : game.awayTeamId;
  if (!info.espnPath || !teamId) throw new Error("Historical roster IDs unavailable for this matchup");
  const key = `${info.espnPath}:${teamId}:${year}`, previous = cache.get(key);
  const context = { opponentName: isHome ? game.awayTeam : game.homeTeam, opponentAbbr: isHome ? game.awayAbbr : game.homeAbbr, gameId: game.id, isHome };
  if (previous && previous.expires > Date.now()) return previous.athletes.map(p => ({ ...p, ...context }));
  const url = `${SITE}/${info.espnPath}/teams/${teamId}/roster?season=${year}`;
  const response = await espnFetch(url);
  if (!response.ok) throw new Error("Roster provider unavailable");
  const data = await response.json();
  if (!Array.isArray(data.athletes)) throw new Error("Roster feed unavailable");
  const athletes: RosterAthlete[] = data.athletes.flatMap((g: any) => g.items ?? [g]).filter((a: any) => a.displayName || a.fullName).map((a: any) => ({ id: String(a.id ?? a.displayName), name: a.displayName ?? a.fullName, position: a.position?.abbreviation ?? "", jersey: a.jersey == null ? undefined : String(a.jersey), dob: dateTuple(a.dateOfBirth?.slice(0,10)) ? a.dateOfBirth.slice(0,10) : undefined, sourceUrl: a.links?.find((l: any) => l.href?.startsWith("https://") && l.rel?.includes("playercard"))?.href ?? url, status: a.status?.type ?? a.status?.name, teamId, teamName: isHome ? game.homeTeam : game.awayTeam, teamAbbr: isHome ? game.homeAbbr : game.awayAbbr, league, ...context }));
  cache.set(key, { expires: Date.now() + 300000, athletes });
  return athletes;
}
export async function loadAlignedPropsForGames(league: string, games: ESPNGame[], date: string, catalog: SportsCatalogRecord[], profile?: VoteInput["weightProfileOverride"], cancelled: () => boolean = () => false) {
  const [year, month, day] = date.split("-").map(Number);
  const players: ScoredPlayerProp[] = [], missing: RosterAthlete[] = [];
  let totalScanned = 0, failedTeams = 0;
  const tasks = games.flatMap(game => [{ game, isHome: false }, { game, isHome: true }]);
  for (let i = 0; i < tasks.length && !cancelled(); i += 4) {
    await Promise.all(tasks.slice(i, i + 4).map(async ({ game, isHome }) => {
      let roster: RosterAthlete[];
      try { roster = await fetchRoster(league, game, isHome, year); } catch { failedTeams++; return; }
      if (cancelled()) return;
      const raw = buildSportsInput(game, year, month, day, league, catalog);
      const baseline: VoteInput = { ...raw, weightProfileOverride: profile, home: { ...raw.home, people: raw.home.people.filter(p => /^(coach|manager|owner|staff)$/.test(p.role)), gematriaPeople: [] }, away: { ...raw.away, people: raw.away.people.filter(p => /^(coach|manager|owner|staff)$/.test(p.role)), gematriaPeople: [] } };
      for (let n = 0; n < roster.length; n++) {
        if (cancelled()) return;
        const source = roster[n];
        if (!source) continue;
        const stored = catalog.find(p => p.kind === "person" && normalizeSportsName(p.name) === normalizeSportsName(source.name));
        const athlete = { ...source, dob: stored?.date ?? source.dob, jersey: stored?.jersey || source.jersey, sourceUrl: stored?.sourceUrl ?? source.sourceUrl };
        totalScanned++;
        const score = scorePlayerForGameDay(athlete, baseline);
        if (score) players.push(score); else missing.push(athlete);
        // Let input/scroll events run while full rosters are decoded.
        if (n % 8 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
    }));
  }
  players.sort((a,b) => b.score - a.score || a.name.localeCompare(b.name));
  return { players, missing, totalScanned, failedTeams };
}
