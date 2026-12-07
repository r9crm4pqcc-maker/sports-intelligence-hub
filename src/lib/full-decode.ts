// Full 5-part decode (Game Energies, Teams, Key Players, City, Stadium) + Healingood-style date matrix.
import { reduceNum, lifePath, foundingPath, dayOfYear, luckyNumber, chineseSign, chineseMonthSign, SIGNS, learnedNumberRelation, numberRelation, type Num } from "./vote-decode";
import { calcPersonalYear } from "./numerology";
import { compat } from "./number-compatibility";
import { fmtMD, healingood } from "./healingood";
import { sportsCycles, personalHourArc, venueLocalTimeLabel } from "./sports-cycles";
import { chineseYear, moonPhaseAt } from "./sports-decode";
import { learningActive } from "./sports-learning";
import { cueMatchPercent } from "./path28";
import { localHourDate } from "./sports-clock";
import { candidateSportsLifePath } from "./sports-method-candidate";
import { ciphers, type CipherSet } from "./gematria-code";


export type Tri = [number, number, number];
const STEMS = ["Wood", "Wood", "Fire", "Fire", "Earth", "Earth", "Metal", "Metal", "Water", "Water"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (m: number) => MONTHS[(m - 1 + 12) % 12];
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const ordinal = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / 86400000) + 719163;
const num = (n: number): Num => ({ compound: n, reduced: reduceNum(n) });
export const show = (n: Num) => (n.compound === n.reduced ? `${n.reduced}` : `${n.compound}/${n.reduced}`);
const digits = (n: number) => [...String(Math.abs(n))].reduce((a, c) => a + +c, 0);

export function isoWeek(y: number, m: number, d: number): number {
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - y0) / 86400000 + 1) / 7);
}

export function moon(y: number, m: number, d: number, gameStartTime?: string, venueTimeZone?: string | null) {
  const exact = gameStartTime ? moonPhaseAt(gameStartTime, venueTimeZone ?? undefined) : null;
  if (exact) {
    const localTime = venueTimeZone ? venueLocalTimeLabel(gameStartTime!, venueTimeZone) : null;
    const context = localTime
      ? ` · venue-local kickoff ${localTime}`
      : " · exact kickoff phase; venue timezone not verified";
    return { phase: exact.phase, illum: exact.illumination, label: `${exact.phase}, ${exact.illumination}% lit${context}` };
  }
  const syn = 29.530588853;
  const age = ((((Date.UTC(y, m - 1, d, 12) - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % syn) + syn) % syn;
  const illum = Math.round(((1 - Math.cos((2 * Math.PI * age) / syn)) / 2) * 100);
  const phase = age < 1.85 ? "New Moon" : age < 5.54 ? "Waxing Crescent" : age < 9.23 ? "First Quarter" : age < 12.92 ? "Waxing Gibbous"
    : age < 16.61 ? "Full Moon" : age < 20.3 ? "Waning Gibbous" : age < 23.99 ? "Last Quarter" : age < 27.68 ? "Waning Crescent" : "New Moon";
  const context = gameStartTime ? " · kickoff time unavailable; date-level estimate" : "";
  return { phase, illum, label: `${phase}, ${illum}%${context}` };
}

const yearStem = (y: number) => (((y - 4) % 10) + 10) % 10;
export const yearPillar = (y: number) => `${STEMS[yearStem(y)]} ${chineseSign(y)}`;
export function monthPillar(y: number, m: number, d: number) {
  const sign = chineseMonthSign(m, d);
  const fromTiger = (SIGNS.indexOf(sign) - 2 + 12) % 12;
  const stem = ((yearStem(y) % 5) * 2 + 2 + fromTiger) % 10;
  return `${STEMS[stem]} ${sign}`;
}
const dayStem = (y: number, m: number, d: number) => (ordinal(y, m, d) + 4) % 10;
export function hourPillar(y: number, m: number, d: number, hour: number) {
  const b = Math.floor((hour + 1) / 2) % 12;
  const stem = ((dayStem(y, m, d) % 5) * 2 + b) % 10;
  const start = (b * 2 + 23) % 24;
  const h12 = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;
  return `${STEMS[stem]} ${SIGNS[b]} (${h12(start)} – ${h12((start + 2) % 24)})`;
}

/** Healingood-style date matrix built from the number chart. */
const SUITS = ["♥", "♣", "♦", "♠"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
/** Destiny Cards solar value: 55 − (2×month + day). 0 = Joker (Dec 31). */
export const solarValue = (m: number, d: number) => 55 - (2 * m + d);
export function birthCard(m: number, d: number): string {
  const v = solarValue(m, d); if (v <= 0) return "Joker";
  return `${RANKS[(v - 1) % 13]}${SUITS[Math.floor((v - 1) / 13)]}`;
}
/** Twin (Soulmate) days: every other day of the year carrying the same Birth Card. */
export function twinDays(m: number, d: number): string[] {
  const v = solarValue(m, d); const out: string[] = [];
  for (let mm = 1; mm <= 12; mm++) { const dd = 55 - v - 2 * mm; if (dd >= 1 && dd <= dim(2001, mm) && !(mm === m && dd === d)) out.push(`${monthName(mm)} ${dd}`); }
  return out;
}
export interface DateMatrix { fatal: string[]; challenging: string[]; soulmate: string[]; beneficial: string[]; lovers: string[]; today: string[] }
/** Diagonal track: every date where day + 2×month = k. */
export function track(k: number): string[] {
  const out: string[] = [];
  for (let m = 1; m <= 12; m++) { const d = k - 2 * m; if (d >= 1 && d <= dim(2001, m)) out.push(`${monthName(m)} ${d}`); }
  return out;
}
/** Date matrix straight from the Healingood 366-day chart for the birth / founding day. */
export function dateMatrix(b: Tri, game: Tri): DateMatrix {
  const [, bm, bd] = b;
  const h = healingood(bm, bd);
  const L = (k: keyof typeof h) => h[k].map(fmtMD);
  const fatal = L("fatal"), soulmate = L("soulmate"), beneficial = L("beneficial"), challenging = L("challenging"), lovers = L("lovers");
  const [, gm, gd] = game; const today: string[] = []; const g = `${monthName(gm)} ${gd}`;
  if (gm === bm && gd === bd) today.push("Game is on the birthday — Beneficial");
  if (soulmate.includes(g)) today.push("Game date is a Soulmate date");
  if (fatal.includes(g)) today.push("Game date is a Fatal Attraction date");
  if (beneficial.includes(g)) today.push("Game date is a Beneficial date");
  if (lovers.includes(g)) today.push("Game date is a Lovers & Friends date");
  if (challenging.includes(g)) today.push("Game date is a Challenging / Rival date");
  return { fatal, challenging, soulmate, beneficial, lovers, today };
}
export function dateScore(m: DateMatrix): number {
  let s = 0;
  for (const t of m.today) { if (/Soulmate|Beneficial/.test(t)) s += 1; if (/Challenging/.test(t)) s -= 1; if (/Fatal/.test(t)) s -= 0.5; }
  return s;
}

export interface CycleRead {
  date: Tri; gameDate: Tri; lp: Num; secondary: Num; doy: number; doyRoot: number; woy: number; woyRoot: number;
  moon: ReturnType<typeof moon>; yearP: string; monthP: string;
  py: Num; pyFullCode: number; pyCycleYear: number; compatibility: number | null; hourKnown: boolean; pm: Num; pd: Num; pw: Num; ph: [number, number, number]; lucky: number; luckyRoot: number; matrix: DateMatrix;
}
/** Every cycle for one dated entity (team, player, city, stadium) on the game day. */
export function readEntity(b: Tri, game: Tri, kickoffHour: number | null, founding = false, candidateMethod = false): CycleRead {
  const [y, m, d] = b; const [gy, gm, gd] = game;
  const lp = (founding ? foundingPath : lifePath)(y,m,d);
  const cycles = sportsCycles(m,d,gy,gm,gd), lucky = luckyNumber(y,m);
  const arc = kickoffHour == null ? null : personalHourArc(cycles.pd.reduced, kickoffHour);
  // Personal day and the kickoff hour arc are shown. They do not score the side.
  return { date: b, gameDate: game, lp, secondary: num(d), doy: 0, doyRoot: 0, woy: 0, woyRoot: 0,
    moon: { phase: "", illum: 0, label: "" }, yearP: `${STEMS[yearStem(y)]} ${chineseSign(y,m,d)}`, monthP: monthPillar(y,m,d),
    py: { compound: cycles.py.compound, reduced: cycles.py.root }, pyFullCode: cycles.py.fullCode, pyCycleYear: cycles.py.cycleYear,
    compatibility: null, hourKnown: arc != null, pm: cycles.pm, pd: cycles.pd, pw: num(reduceNum(cycles.pm.reduced + isoWeek(gy, gm, gd))), ph: arc ? [arc[0].reduced, arc[1].reduced, arc[2].reduced] : [0, 0, 0], lucky, luckyRoot: reduceNum(lucky),
    matrix: { ...dateMatrix(b,game), lovers: [], today: dateMatrix(b,game).today.filter(t=>!/Lovers/.test(t)) } };

}

export interface GameEnergies { lp: Num; secondary: Num; doy: number; doyRoot: number; woy: number; woyRoot: number; moon: ReturnType<typeof moon>; yearP: string; monthP: string; hourP: string[]; universalYear: Num; universalMonth: Num; transits: string[] }
export function gameEnergies(game: Tri, kickoffHour: number | null, gameStartTime?: string, venueTimeZone?: string | null): GameEnergies {
  const [y, m, d] = game;
  const uy = reduceNum(digits(y));
  return { lp: lifePath(y,m,d), secondary: num(d), doy: 0, doyRoot: 0, woy: 0, woyRoot: 0,
    moon: { phase: "", illum: 0, label: "" }, yearP: `${STEMS[yearStem(y)]} ${chineseSign(y,m,d)}`, monthP: monthPillar(y,m,d),
    hourP: [], universalYear: num(digits(y)), universalMonth: num(uy+m), transits: [] };

}

export const recordRoot = (rec?: string) => {
  const m = rec?.match(/(\d+)-(\d+)/); if (!m) return null;
  return reduceNum(+m[1] + +m[2]);
};
/** Display-only: production runVotes is the sole sports scoring path. */
export function sideScore(_r: CycleRead, _gameLp: number, _w = 1, _learned = false): number { return 0; }

/** Five-cipher gematria for a name or phrase. */
export function gematriaOf(text: string): CipherSet {
  return ciphers(text);
}

/** Look for clean riddle matches between a name's ciphers and a set of target numbers (day of year, record endpoints, etc.). */
export function gematriaRiddles(name: string, targets: { n: number; why: string }[]): { cipher: string; value: number; why: string }[] {
  const c = ciphers(name);
  const hits: { cipher: string; value: number; why: string }[] = [];
  const map: [keyof CipherSet, string][] = [
    ["ordinal", "English Ordinal"],
    ["fullReduction", "Full Reduction"],
    ["singleReduction", "Single Reduction"],
    ["reverseOrdinal", "Reverse Ordinal"],
    ["reverseReduction", "Reverse Reduction"],
  ];
  for (const [key, label] of map) {
    for (const t of targets) {
      if (c[key] === t.n) hits.push({ cipher: label, value: c[key], why: t.why });
    }
  }
  return hits;
}

/** Date equations the way the user calculates them (month + day + year pieces). */
export function dateEquations(y: number, m: number, d: number): { expr: string; value: number }[] {
  const yy = y % 100;
  return [
    { expr: `(${m}) + (${d}) + (${yy})`, value: m + d + yy },
    { expr: `(${m}) + (${d}) + ${String(y).split("").join(" + ")}`, value: m + d + [...String(y)].reduce((a, c) => a + +c, 0) },
    { expr: `${m} + ${d} + ${yy}`, value: m + d + yy },
    { expr: `(${m}) + (${d})`, value: m + d },
  ];
}

/** Day of year and days remaining. */
export function dayOfYearInfo(y: number, m: number, d: number): { doy: number; remaining: number } {
  const doy = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  const end = Math.floor((Date.UTC(y, 11, 31) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  return { doy, remaining: end - doy };
}

/** Expanded riddle targets: day of year, days remaining, date equations, and record endpoints. */
export function gematriaTargets(y: number, m: number, d: number, records: { name: string; record?: string }[]): { n: number; why: string }[] {
  const { doy, remaining } = dayOfYearInfo(y, m, d);
  const targets: { n: number; why: string }[] = [
    { n: doy, why: `${doy}th day of the year` },
    { n: remaining, why: `${remaining} days remaining` },
  ];
  for (const eq of dateEquations(y, m, d)) {
    targets.push({ n: eq.value, why: `date ${eq.expr} = ${eq.value}` });
  }
  for (const r of records) {
    const match = r.record?.match(/(\d+)-(\d+)/);
    if (!match) continue;
    const w = +match[1], l = +match[2];
    targets.push({ n: w, why: `${r.name} wins ${w}` });
    targets.push({ n: l, why: `${r.name} losses ${l}` });
    targets.push({ n: w + l, why: `${r.name} games ${w + l}` });
  }
  return targets;
}
