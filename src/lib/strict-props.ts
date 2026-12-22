import { readEntity, gameEnergies, show, type Tri } from "./full-decode";
import { calendarMirror, dayRoot } from "./sports-final-rules";
import type { TDDepth } from "./touchdown-depth";

/** Most players a strict board ever lists for one slate. */
export const STRICT_BOARD_CAP = 12;
export type NumberFamily = "3-6-9" | "1-5-7" | "2-4-8-11-22";
export type StrictRead = {
  /** Direct hits: the player's number IS the day's number, the birthday day-of-month, or the jersey is the date. */
  exact: string[];
  /** Same number family as the day, without being the same number. */
  family: string[];
  /** Completed-game involvement before kickoff; null when it could not be checked. */
  usage: string | null;
  role: boolean;
  qualifies: boolean;
  points: number;
};

/** Every number 1–33 belongs to one family, so no calendar day is ever empty. */
export function numberFamily(n: number): NumberFamily {
  const root = dayRoot(n);
  if ([3, 6, 9, 33].includes(root)) return "3-6-9";
  if ([1, 5, 7].includes(root)) return "1-5-7";
  return "2-4-8-11-22";
}
/** 2, 11 and 20 read as one number, and 33 reads with 6, so a compound or master number never hides a match. */
const norm = (n: number) => { const root = dayRoot(n); return root === 2 ? 11 : root === 33 ? 6 : root; };
const same = (a: number, b: number) => norm(a) === norm(b);
const TD_ROLE = /^(RB|FB|WR|TE)$/;

/**
 * Strict player read for one game date. General by design: it compares the player's Life Path and birth day
 * with the Universal Day and the calendar day on any date, then asks for real prior-game involvement.
 * It ranks a short board; it does not estimate a probability.
 */
export function strictPropRead(input: { dob: Tri; game: Tri; position: string; jersey?: string; touchdown?: TDDepth; needsUsage: boolean }): StrictRead {
  const { dob, game, touchdown } = input;
  const read = readEntity(dob, game, null, false, true), day = gameEnergies(game, null);
  const ud = day.lp.reduced, cal = game[2], lp = read.lp.reduced, born = dob[2];
  const exact: string[] = [], family: string[] = [];
  const lpText = show(read.lp), udText = show(day.lp);
  if (same(lp, ud)) exact.push(`Life Path ${lpText} is the Universal Day ${udText}`);
  else if (numberFamily(lp) === numberFamily(ud)) family.push(`Life Path ${lpText} shares the ${numberFamily(ud)} family with Universal Day ${udText}`);
  if (same(lp, cal)) exact.push(`Life Path ${lpText} matches the ${cal}th`);
  if (born === cal) exact.push(`Born on the ${born}th, playing on the ${cal}th`);
  else if (same(born, cal)) exact.push(`Birth day ${born} reduces to the day number ${dayRoot(cal)}`);
  else if (same(born, ud)) exact.push(`Birth day ${born} is the Universal Day ${udText}`);
  else if (numberFamily(born) === numberFamily(cal)) family.push(`Birth day ${born} shares the ${numberFamily(cal)} family with the ${cal}th`);
  const mirror = calendarMirror(input.jersey, cal);
  if (mirror === 2) exact.push(`Jersey #${input.jersey} is today's date`);
  else if (mirror === 1) family.push(`Jersey #${input.jersey} reduces to the day number ${dayRoot(cal)}`);

  const role = !input.needsUsage || TD_ROLE.test(input.position.toUpperCase());
  let usage: string | null = null, used = !input.needsUsage, usagePoints = 0;
  if (input.needsUsage && touchdown && touchdown.games > 0) {
    const redZone = touchdown.redZone ?? 0;
    used = touchdown.touchdowns > 0 || redZone >= 3;
    usagePoints = (touchdown.scoredGames * 2 >= touchdown.games ? 2 : touchdown.scoredGames > 0 ? 1 : 0) + (redZone >= 6 ? 1 : 0);
    usage = `${touchdown.touchdowns} TD in the last ${touchdown.games} team games · ${redZone} red-zone looks`;
  }
  const matched = exact.length >= 1 || family.length >= 2;
  return { exact, family, usage, role, qualifies: role && used && matched, points: exact.length * 2 + family.length + usagePoints };
}

/** Order a slate and keep only the short board. Ties fall to prior scoring, then name, so the order is stable. */
export function strictBoard<T extends { name: string; strict?: StrictRead; touchdown?: TDDepth }>(players: T[], cap = STRICT_BOARD_CAP): T[] {
  return players.filter(p => p.strict?.qualifies)
    .sort((a, b) => (b.strict?.points ?? 0) - (a.strict?.points ?? 0) || (b.touchdown?.scoredGames ?? 0) - (a.touchdown?.scoredGames ?? 0) || (b.touchdown?.redZone ?? 0) - (a.touchdown?.redZone ?? 0) || a.name.localeCompare(b.name))
    .slice(0, cap);
}
