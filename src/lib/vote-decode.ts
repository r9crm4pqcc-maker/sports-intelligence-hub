import { enforceSportsLayerOrder, SPORTS_DAY_MOOD, OFFICIATING_UNCERTAINTY } from "./sports-layer-policy";
import { chineseSignFor } from "./chinese-new-year";
import { calcPersonalDay, calcPersonalYear } from "./numerology";
import { compat } from "./gg33";
// Learned follows the user-specified hierarchy: numerology leads; zodiac and
// planetary layers modify it; colors and full gematria remain supporting.
import { pythagoreanValue } from "./numerology";
import { chineseYear, moonPhase, moonPhaseAt } from "./sports-decode";
import { healingood } from "./healingood";
import { colorsForDay } from "./colorology";
import { learningActive } from "./sports-learning";
import { ruleId } from "./sports-rules";
import ratings from "./team-ratings.json";
import { TEAM_COLORS } from "./sports-colors";
import { sportsCycles, venueLocalTimeLabel } from "./sports-cycles";
import { masterRuleVotes } from "./sports-master-rules";
import { COLOR_PRIMARY, learnedColorLabel, learnedColorNumber, learnedColorNumbers, sumTeamLogoColors, teamLogoColorCodeLabel } from "./sports-color-code";
import { calibratedWeightDetails } from "./sports-weights";
import { COMPAT as LEARNED_COMPAT } from "./sports-decode";
import { recordVibrations } from "./sports-record-vibrations";
import { learnedScreenshotVotes } from "./learned-screenshot-signals";
import { candidateSportsLifePath, type SportsPersonRole } from "./sports-method-candidate";
export { TEAM_COLORS } from "./sports-colors";
import {
  adjacentMasterForJersey,
  isChampionshipEvent,
  shouldFadeNineLifePathStar,
  sevenEnergyInjuryCaution,
} from "./sports-prediction-rules";

export let NUMEROLOGY_FIRST = true;
export function setNumerologyFirst(v: boolean) { NUMEROLOGY_FIRST = v; }
export type Side = "home" | "away";
export type Step = "Game-day energy" | "Team core" | "Number pairs" | "Chinese zodiac" | "Stars & venue" | "Colors" | "Records";
export interface Vote {
  side: Side;
  weight: number;
  layer: Step;
  reason: string;
  priority?: number;
  baseWeight?: number;
  weightMultiplier?: number;
  appliedWeight?: number;
  weightSource?: "league" | "global" | "default" | "raw" | "unscaled";
  signalId?: string;
  eventKey?: string;
}

const MASTERS = new Set([11, 22, 33]);
const sumDigits = (n: number) => String(Math.abs(n)).split("").reduce((a, d) => a + Number(d), 0);
/** Only a pure 2 is 2; any bigger number that reduces to 2 (20, 101, 200…) reads as 11. */
export function reduceNum(n: number): number {
  let x = n;
  while (x > 9 && !MASTERS.has(x)) x = sumDigits(x);
  return x === 2 && Math.abs(n) !== 2 ? 11 : x;
}
export interface Num { compound: number; reduced: number }
/** Calendar part for the calculator: 11, 20 and 22 stay whole (never 1+1, 2+0, 2+2); anything else digit-sums. */
const KEEP_WHOLE = new Set([11, 20, 22]);
export const calcPart = (n: number): number => (KEEP_WHOLE.has(n) ? n : sumDigits(n));
export function lifePath(y: number, m: number, d: number): Num {
  const compound = sumDigits(y) + calcPart(m) + calcPart(d);
  return { compound, reduced: reduceNum(compound) };
}
/** Cue franchise date: the month stays whole, so November 1, 1947 is 11+1+21 = 33, not 24/6. */
export function foundingPath(y: number, m: number, d: number): Num {
  const compound = sumDigits(y) + m + sumDigits(d);
  return { compound, reduced: reduceNum(compound) };
}
/** Day-of-month energy: the 8th = 8, the 19th = 19/1, the 28th = 28/1. */
export const dayEnergy = (d: number): Num => ({ compound: d, reduced: reduceNum(d) });
export const ord = (n: number) => `${n}${[11,12,13].includes(n % 100) ? "th" : ["th","st","nd","rd"][n % 10] ?? "th"}`;
export const fmt = (n: Num) => (n.compound === n.reduced ? `${n.reduced}` : `${n.compound}/${n.reduced}`);

/** Does a number touch any of the day's energies? 28 carries both 8 (wealth) and 1. */
function touches(n: Num, day: number[]): boolean {
  const vals = new Set([n.reduced, n.compound]);
  if (n.compound === 28) { vals.add(8); vals.add(1); }
  return day.some(d => vals.has(d));
}

// ── Number pairs ────────────────────────────────────────────────────────────
export function numberRelation(a: number, b: number): "worst" | "enemy" | "soulmate" | "friend" | "same" | "neutral" {
  const p = (x: number, y: number) => (a === x && b === y) || (a === y && b === x);
  if (p(1, 9)) return "worst";
  if (p(3, 4)) return "enemy";
  if (p(7, 11)) return "soulmate";
  if (p(3, 5) || p(3, 7)) return "friend";
  if (a === b) return "same";
  // GG33 compatibility chart
  const x = compat(a, b).rel, y = compat(b, a).rel;
  if (x === "enemy" || y === "enemy") return "enemy";
  if (x === "friendly") return "friend";
  return "neutral";
}

/** Learned-only compatibility rules from the user's sports matrix. */
export function learnedNumberRelation(a: number, b: number): "worst" | "enemy" | "soulmate" | "friend" | "same" | "neutral" {
  const pair = (x: number, y: number) => (a === x && b === y) || (a === y && b === x);
  if (pair(1, 9) || pair(28, 9)) return "worst";
  if (pair(7, 11)) return "soulmate";
  if (pair(6, 2)) return "friend";

  const relation = (left: number, right: number) => {
    const row = LEARNED_COMPAT[left];
    if (!row) return "neutral";
    if (row.enemy.includes(right)) return "enemy";
    if (row.friendly.includes(right)) return "friend";
    if (row.neutral.includes(right)) return "neutral";
    return "neutral";
  };
  const forward = relation(a, b);
  const reverse = relation(b, a);
  if (forward === "enemy" || reverse === "enemy") return "enemy";
  if (forward === "friend" || reverse === "friend") return "friend";
  if (forward === "neutral" || reverse === "neutral") return "neutral";
  return a === b ? "same" : "neutral";
}

// ── Chinese zodiac ──────────────────────────────────────────────────────────
export const SIGNS = ["Rat", "Ox", "Tiger", "Cat", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"] as const;
export type Sign = typeof SIGNS[number];
export const chineseSign = (year: number, month?: number, day?: number): Sign => chineseSignFor(year, month, day);
/** Fixed solar-month spans; every animal month turns on the 6th (Tiger Feb 6 – Mar 5). Rat can open Dec 6 or Dec 7; Pig closes Dec 5, so Rat starts Dec 6. Cat is Mao. Goat is the Wei month. */
export const MONTH_SPAN: Record<Sign, string> = {
  Rat: "Dec 6 / Dec 7 – Jan 5",
  Ox: "Jan 6 – Feb 5",
  Tiger: "Feb 6 – Mar 5",
  Cat: "Mar 6 – Apr 5",
  Dragon: "Apr 6 – May 5",
  Snake: "May 6 – Jun 5",
  Horse: "Jun 6 – Jul 5",
  Goat: "Jul 6 – Aug 5",
  Monkey: "Aug 6 – Sep 5",
  Rooster: "Sep 6 – Oct 5",
  Dog: "Oct 6 – Nov 5",
  Pig: "Nov 6 – Dec 5",
};
export function chineseMonthSign(month: number, day: number): Sign {
  const m = day >= 6 ? month : month - 1;
  return SIGNS[((m % 12) + 12) % 12];
}
export const TRINES: Sign[][] = [["Rat", "Monkey", "Dragon"], ["Ox", "Rooster", "Snake"], ["Horse", "Dog", "Tiger"], ["Cat", "Pig", "Goat"]];
export const CLASHES: [Sign, Sign][] = [["Rat", "Horse"], ["Ox", "Goat"], ["Tiger", "Monkey"], ["Cat", "Rooster"], ["Dragon", "Dog"], ["Snake", "Pig"]];
export function signRelation(a: Sign, b: Sign): "friend" | "enemy" | "neutral" {
  if (CLASHES.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return "enemy";
  if (TRINES.some(t => t.includes(a) && t.includes(b))) return "friend";
  // Rat & Ox are soulmates — the only friendly pair outside the four groups.
  if ((a === "Rat" && b === "Ox") || (a === "Ox" && b === "Rat")) return "friend";
  return "neutral";
}
/** Named bonds: Rat & Ox are soulmates; Horse (7th sign) & Dog (11th sign) are the greatest friends, not soulmates. */
export function signBond(a: Sign, b: Sign): "soulmates" | "best friends" | null {
  if ((a === "Rat" && b === "Ox") || (a === "Ox" && b === "Rat")) return "soulmates";
  if ((a === "Horse" && b === "Dog") || (a === "Dog" && b === "Horse")) return "best friends";
  return null;
}
/** Liu He secret friends. Cat stands in for Rabbit, matching this chart. */
const SECRET_FRIEND: Record<Sign, Sign> = { Rat: "Ox", Ox: "Rat", Tiger: "Pig", Pig: "Tiger", Cat: "Dog", Dog: "Cat", Dragon: "Rooster", Rooster: "Dragon", Snake: "Monkey", Monkey: "Snake", Horse: "Goat", Goat: "Horse" };
/** Liu Hai secret enemies (harms), distinct from the six clashes. */
const SECRET_ENEMY: Record<Sign, Sign> = { Rat: "Goat", Goat: "Rat", Ox: "Horse", Horse: "Ox", Tiger: "Snake", Snake: "Tiger", Cat: "Dragon", Dragon: "Cat", Monkey: "Pig", Pig: "Monkey", Rooster: "Dog", Dog: "Rooster" };
export function secretRelation(a: Sign, b: Sign): "secret-friend" | "secret-enemy" | null {
  if (a === b) return null;
  if (SECRET_FRIEND[a] === b) return "secret-friend";
  if (SECRET_ENEMY[a] === b) return "secret-enemy";
  return null;
}

// ── User-supplied sports color code ──────────────────────────────────────────
export const COLOR_NUMBERS: Record<string, number[]> = Object.fromEntries(
  Object.entries(COLOR_PRIMARY).map(([name, value]) => [name, Array.isArray(value) ? [...value] : [value as number]]),
);
/** Primary user-supplied number of a color (first listed), or null. */
export function colorNum(name: string): number | null {
  return learnedColorNumber(name);
}
export const colorNumsLabel = (name: string) => learnedColorLabel(name);
export const isWorstPair = (a: number, b: number) => numberRelation(reduceNum(a), reduceNum(b)) === "worst";

export type ColorFamily = "red" | "black" | "blue" | "white" | "gold" | "green" | "other";
export type ColorRel = "friend" | "neutral" | "enemy";

/** Shem color families. Red = 9. Black pairs with red as dangerous. Blue and white are preferred. Gold/yellow = 8-17-26-28. Green = 3 or 8. */
export function colorFamily(name: string): ColorFamily {
  const n = name.trim().toLowerCase();
  if (/red|crimson|scarlet|burgundy|maroon|ruby|cardinal/.test(n)) return "red";
  if (/black|licorice|asphalt/.test(n)) return "black";
  if (/gold|yellow|amber|brass|bronze/.test(n)) return "gold";
  if (/green|emerald/.test(n)) return "green";
  if (/white|ivory|cream|silver|pewter|eggshell/.test(n)) return "white";
  if (/blue|navy|azure|teal|turquoise|aqua|indigo|royal/.test(n)) return "blue";
  return "other";
}

/** One number for jersey resonance. Red and black are 9. Gold is 8. Green is 3. Blue/white fall back to GG33. */
export function sportColorNumber(name: string): number | null {
  return learnedColorNumber(name);
}

export function colorVsEnergy(name: string, n: number): ColorRel {
  const codes = learnedColorNumbers(name);
  if (!codes.length) return "neutral";
  const roots = codes.map(reduceNum);
  const energy = reduceNum(n);
  if (roots.includes(energy)) return "friend";
  if ((energy === 1 && roots.includes(11)) || (energy === 11 && roots.includes(1))) return "friend";
  if (energy === 7 && (
    roots.includes(7) ||
    roots.includes(11) ||
    (/^(grey|gray)$/i.test(name.trim()) && roots.includes(1))
  )) return "friend";
  if (/gold/i.test(name.trim())) return "friend";
  // Colors that do not match a documented positive rule stay neutral; they
  // never create a negative vote just for being a mismatch.
  return "neutral";
}

export function colorVsColor(a: string, b: string): ColorRel {
  const fa = colorFamily(a), fb = colorFamily(b);
  const danger = (f: ColorFamily) => f === "red" || f === "black";
  const calm = (f: ColorFamily) => f === "blue" || f === "white";
  if (fa !== "other" && fb !== "other") {
    if (fa === fb) return "friend";
    if (danger(fa) && danger(fb)) return "enemy";
    if ((danger(fa) && calm(fb)) || (calm(fa) && danger(fb))) return "enemy";
    if ((fa === "gold" && fb === "green") || (fa === "green" && fb === "gold")) return "friend";
    if ((fa === "gold" || fa === "green") && (calm(fb) || fa === fb)) return "friend";
    if ((fb === "gold" || fb === "green") && calm(fa)) return "friend";
    return "neutral";
  }
  const na = sportColorNumber(a), nb = sportColorNumber(b);
  if (na == null || nb == null) return "neutral";
  const rel = numberRelation(reduceNum(na), reduceNum(nb));
  if (rel === "enemy" || rel === "worst") return "enemy";
  if (rel === "friend" || rel === "same" || rel === "soulmate") return "friend";
  return "neutral";
}

export interface ColorPoint { side: Side; weight: number; reason: string }
export function colorStack(o: {
  homeColor?: string; awayColor?: string; homeColors?: string[]; awayColors?: string[];
  dayEnergies: number[];
  homeCycle: number[]; awayCycle: number[];
  homeJersey?: { name: string; numbers: number[] };
  awayJersey?: { name: string; numbers: number[] };
  nineDay: boolean;
  relation?: (a: number, b: number) => ReturnType<typeof numberRelation>;
}): { points: ColorPoint[]; volatility: string | null } {
  const relationForColor = o.relation ?? numberRelation;
  const bag: Record<Side, number> = { home: 0, away: 0 };
  const points: ColorPoint[] = [];
  const give = (side: Side, weight: number, reason: string) => {
    const room = 0.5 - bag[side];
    const w = Math.round(Math.min(weight, room) * 100) / 100;
    if (w <= 0) return;
    bag[side] = Math.round((bag[side] + w) * 100) / 100;
    points.push({ side, weight: w, reason });
  };
  const colorsFor = (values: (string | undefined)[]) =>
    [...new Set(values.filter((value): value is string => !!value).map(value => value.trim()).filter(Boolean))];
  const homeColors = colorsFor([...(o.homeColors ?? []), o.homeColor]);
  const awayColors = colorsFor([...(o.awayColors ?? []), o.awayColor]);
  const dayHas = (energy: number) => o.dayEnergies.some(value => reduceNum(value) === energy);
  const isBlue = (color: string) => /\bblue\b|\bnavy\b/i.test(color);
  const isYellow = (color: string) => /\byellow\b/i.test(color);
  const isGold = (color: string) => /\bgold\b/i.test(color);
  const dayLine = (side: Side, colors: string[]) => {
    const match = colors.find(color => o.dayEnergies.some(energy => colorVsEnergy(color, energy) === "friend"));
    if (match) give(side, 0.2, `${match} color supports a matching Universal or calendar-day energy`);
    if (dayHas(7)) {
      const supported = colors.filter(color => {
        const codes = learnedColorNumbers(color).map(reduceNum);
        return codes.includes(7) || codes.includes(11) || (/^(grey|gray)$/i.test(color) && codes.includes(1));
      });
      if (supported.length) give(side, 0.15, `7-day color support from ${supported.join(", ")} (7/11 partnership; Grey 28/1 included)`);
    }
    if (dayHas(6) && colors.some(isBlue) && colors.some(isYellow))
      give(side, 0.2, "Blue + Yellow color stack reduces to 6 on a 6-energy day");
    if (colors.some(isGold)) give(side, 0.1, "Gold (11) adds a small supporting color signal");
  };
  const cycleLine = (side: Side, colors: string[], cycle: number[]) => {
    if (!cycle.length) return;
    const match = colors.find(color => cycle.some(energy => colorVsEnergy(color, energy) === "friend"));
    if (match) give(side, 0.1, `${match} supports the team's or key player's personal cycle`);
  };
  const combinedCodeLine = (side: Side, colors: string[]) => {
    const code = sumTeamLogoColors(colors);
    if (!code) return;
    const supportiveMatch = o.dayEnergies.find(energy =>
      [code.compound, code.reduced].some(value => {
        const relation = relationForColor(reduceNum(value), reduceNum(energy));
        return relation === "same" || relation === "friend" || relation === "soulmate";
      }),
    );
    if (supportiveMatch != null)
      give(side, 0.08, `Combined logo-color code ${teamLogoColorCodeLabel(colors)} supports day energy ${supportiveMatch}`);
    if (code.partial33 && o.dayEnergies.some(energy => [6, 33].includes(reduceNum(energy))))
      give(side, 0.05, "Color sum 13/4 carries a partial 33 frequency on a 6/33 day");
  };
  dayLine("home", homeColors);
  dayLine("away", awayColors);
  cycleLine("home", homeColors, o.homeCycle);
  cycleLine("away", awayColors, o.awayCycle);
  combinedCodeLine("home", homeColors);
  combinedCodeLine("away", awayColors);
  const jerseyLine = (side: Side, colors: string[], jersey?: { name: string; numbers: number[] }) => {
    if (!jersey) return;
    const match = colors.find(color => {
      const codes = learnedColorNumbers(color);
      return jersey.numbers.some(n => codes.some(c => n === c || reduceNum(n) === reduceNum(c)));
    });
    if (match) give(side, 0.1, `${jersey.name} jersey code aligns with ${match}`);
  };
  jerseyLine("home", homeColors, o.homeJersey);
  jerseyLine("away", awayColors, o.awayJersey);
  return { points, volatility: null };
}

export type ChartTone = "Beneficial" | "Soulmate" | "Lovers" | "Fatal" | "Challenging" | "Neutral";
/** Healingood tone of a target month/day on a birth or founding chart. */
export function chartTone(birth: readonly [number, number, number], target: readonly [number, number, number]): ChartTone {
  const [, bm, bd] = birth;
  const [, tm, td] = target;
  if (bm === tm && bd === td) return "Beneficial";
  const h = healingood(bm, bd);
  const hit = (k: keyof typeof h) => h[k].some(([m, d]) => m === tm && d === td);
  if (hit("fatal")) return "Fatal";
  if (hit("soulmate")) return "Soulmate";
  if (hit("beneficial")) return "Beneficial";
  if (hit("lovers")) return "Lovers";
  if (hit("challenging")) return "Challenging";
  return "Neutral";
}

/** Wins + losses reduced. A 9 root is the 9-vibration record. */
export function recordVibration(rec?: string): number | null {
  const m = rec?.match(/(\d+)\s*-\s*(\d+)/);
  if (!m) return null;
  return reduceNum(Number(m[1]) + Number(m[2]));
}
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["♥", "♣", "♦", "♠"];
export function birthCardOf(month: number, day: number): string {
  const v = 55 - (2 * month + day);
  if (v <= 0) return "Joker";
  return `${RANKS[(v - 1) % 13]}${SUITS[Math.floor((v - 1) / 13)]}`;
}
function isoWeekNum(y: number, m: number, d: number): number {
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - y0) / 86400000 + 1) / 7);
}
const ECLIPSES: Record<string, string> = {
  "2025-03-14": "Total lunar eclipse",
  "2025-03-29": "Partial solar eclipse",
  "2025-09-07": "Total lunar eclipse",
  "2025-09-21": "Partial solar eclipse",
  "2026-02-17": "Annular solar eclipse",
  "2026-03-03": "Total lunar eclipse",
  "2026-08-12": "Total solar eclipse",
  "2026-08-28": "Partial lunar eclipse",
  "2027-02-06": "Annular solar eclipse",
  "2027-02-20": "Penumbral lunar eclipse",
  "2027-07-18": "Penumbral lunar eclipse",
  "2027-08-02": "Total solar eclipse",
  "2027-08-17": "Penumbral lunar eclipse",
  "2028-01-12": "Partial lunar eclipse",
  "2028-01-26": "Annular solar eclipse",
  "2028-07-06": "Partial lunar eclipse",
  "2028-07-22": "Total solar eclipse",
  "2028-12-31": "Total lunar eclipse",
};

// ── Special numbers ─────────────────────────────────────────────────────────
export const SPECIAL_NUMBERS: Record<number, string> = {
  27: "27 is an important number in sports (baseball)",
  18: "18 is a very important number in gambling",
  3: "3 is luck",
  12: "12 is beginner's luck that can't be repeated",
  55: "55 is retained as the supplied lucky-number observation",
  7: "7 is the supplied injury, isolation and mental-energy caution — not a physical-power boost",
};

// ── Inputs ──────────────────────────────────────────────────────────────────
export interface VotePerson {
  name: string;
  role: SportsPersonRole;
  dob?: string;
  jersey?: string;
  dateSourceUrl?: string;
  lineupSourceUrl?: string;
  lineupSourceUpdated?: string;
}
export interface VoteTeam {
  name: string;
  shortName?: string;
  founded?: [number, number, number];
  colors?: string[];
  record?: string;
  split?: string;
  form?: string;
  streak?: string;
  splitHome?: string;
  splitRoad?: string;
  rest?: number;
  outs?: number;
  h2hWins?: number;
  seriesWins?: number;
  people: VotePerson[];
  /** Additional confirmed game-day starters used only by the Gematria name list. */
  gematriaPeople?: VotePerson[];
}
export interface VoteInput {
  personalTrainingThrough?: string;
  personalTrainingGameIds?: string[];
  /** Offline fitting may request raw rule contributions. No results enter this input. */
  weightMode?: "raw";
  /** Isolated evaluator override; production uses the active Learned/Backup profile. */
  weightProfileOverride?: {
    global: Record<string, number>;
    leagues?: Record<string, Record<string, number>>;
  };
  /** Learned is the frozen main profile; Backup has an independent cloned weight profile. */
  codeMode?: "learned" | "backup";
  /** Learned only: numerology is never capped by stats/environment signals. */
  numerologyFirst?: boolean;
  spiritualSweep?: boolean;
  year: number; month: number; day: number; league?: string;
  eventName?: string;
  home: VoteTeam; away: VoteTeam;
  /** Prior matchup scores and shared series values used by the Learned five-cipher read. */
  priorNumbers?: number[]; sharedSeries?: number[];
  stadiumOpened?: [number, number, number]; cityFounded?: [number, number, number];
  stadium?: string; city?: string; region?: string;
  neutralSite?: boolean;
  /** Kickoff hour in local 0–23. Closing hour is kickoff + 3. */
  hour?: number;
  /** Exact kickoff instant and venue timezone for the Learned game-day moon phase. */
  gameStartTime?: string;
  venueTimeZone?: string;
  /** Individual sport (UFC): `founded` is the fighter's birth date. */
  individual?: boolean;
  /** Isolated validation path; active Learned picks remain unchanged until approved. */
  candidateMethod?: boolean;
}
export interface TeamRead { lp?: Num; foundedDay?: Num; sign?: Sign; name: Num; enemyYear: boolean; hits: string[] }
export interface EntityProfile {
  side: Side | "venue"; role: string; name: string; date?: string;
  lp?: Num; dayOfYear?: number; dayEnergy?: Num; yearSign?: Sign; monthSign?: Sign;
  secondary?: Num; py?: Num; pm?: Num;
  pd?: Num; pdRel?: string; lucky?: number;
}
/** CUE Lucky Number: first digit of birth month + last non-zero digit of birth year, kept whole. */
export function luckyNumber(year: number, month: number): number {
  const m = String(month)[0];
  const y = [...String(year)].reverse().find(c => c !== "0") ?? "0";
  return Number(m + y);
}
export function dayOfYear(y: number, m: number, d: number): number {
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}
export function personalDayFor(b: readonly [number, number, number], y: number, m: number, d: number): Num {
  if (learningActive()) return sportsCycles(b[1], b[2], y, m, d).pd;
  const p = calcPersonalDay(b[1], b[2], m, d, y); return { compound: p.compound, reduced: p.reduced };
}
export interface VoteFlags {
  colorHome: number;
  colorAway: number;
  wealth: string | null;
  userChart: string;
  volatility: string | null;
  masters: string[];
  record9: string[];
  stadium: string[];
  hour: string;
  equalMasters: boolean;
}
export interface VoteDecision {
  /** Absolute vote gap. The card applies +3 to the vote plus the full decode. */
  margin: number;
  threshold: number;
  hard: string[];
  cautions: string[];
  volatility: string[];
  bettor: string[];
  powerColor: string;
  manifestation: string | null;
  eclipse: string | null;
  lunar: string;
}
export interface VoteResult {
  entities: EntityProfile[]; gameDayOfYear: number;
  votes: Vote[]; home: number; away: number; pick: Side; tiebreak: boolean;
  universalDay: Num; universalMonth?: Num; universalYear?: Num; dayOfMonth: Num; yearSign: Sign; monthSign: Sign;
  noPlay: boolean; alerts: string[]; notes: string[]; missing: string[];
  reads: Record<Side, TeamRead>;
  steps: StepRow[]; confidence: number; band: Band;
  audit: VoteAudit;
  flags: VoteFlags;
  decision: VoteDecision;
}
export interface VoteAudit {
  pickedVoteShare: number;
  margin: number;
  signalCount: number;
  activeSignalCount: number;
  agreeingCategories: number;
  opposingCategories: number;
  neutralCategories: number;
  usedTiebreak: boolean;
  coreDataCoverage: { available: number; expected: number };
  missingInputs: string[];
  duplicateEventGroups: { eventKey: string; signals: string[] }[];
}
export const SPIRITUAL_SWEEP = false; // tested on Nov. 7–20 replay: 1 gained, 7 lost — kept off
export const STEP_ORDER: Step[] = ["Game-day energy", "Number pairs", "Chinese zodiac", "Team core", "Stars & venue", "Colors"];
export const STEP_LABELS: Record<Step, string> = {
  "Game-day energy": "1 · Game-day energy", "Team core": "2 · Team identity", "Number pairs": "3 · Number pairs",
  "Chinese zodiac": "4 · Chinese zodiac", "Stars & venue": "5 · Location Decode", "Colors": "6 · Colorology (0–2)", "Records": "7 · Records",
};
export interface StepRow { step: Step; label: string; edge: Side | null; reason: string }
export type Band = "Challenging" | "Mixed" | "Good" | "Strong" | "Exceptional";
export function confidenceBand(c: number): Band {
  if (c >= 85) return "Exceptional";
  if (c >= 70) return "Strong";
  if (c >= 50) return "Good";
  if (c >= 30) return "Mixed";
  return "Challenging";
}
/** Picked side's share of votes, minus penalties, clamped 0–100. */
export function computeConfidence(o: { winner: number; loser: number; noPlay: boolean; alerts: number; missing: number; tiebreakOnly: boolean }): number {
  const tot = o.winner + o.loser;
  let c = tot ? (100 * o.winner) / tot : 50;
  if (o.noPlay) c -= 30;
  c -= 10 * o.alerts;
  c -= 5 * o.missing;
  if (o.tiebreakOnly) c -= 10;
  return Math.max(0, Math.min(100, Math.round(c)));
}

const RATING_HOME: Record<string, number> = { MLB: 28, NFL: 48, NHL: 35, NBA: 50 };
const RATING_B2B: Record<string, number> = { MLB: 0, NFL: 0, NHL: 50, NBA: 40 };
function teamRatingVote(inp: VoteInput, add: (side: Side, weight: number, layer: Step, reason: string) => void) {
  if (inp.individual) return false;
  const league = inp.league ?? "";
  const table = (ratings as Record<string, Record<string, { elo: number; last: string }>>)[league];
  const home = table?.[inp.home.name];
  const away = table?.[inp.away.name];
  if (!home || !away) return false;
  const game = Date.UTC(inp.year, inp.month - 1, inp.day);
  if (Date.parse(home.last) >= game || Date.parse(away.last) >= game) return false;
  const rest = (last: string) => (game - Date.parse(last + "T00:00:00Z")) / 86400000;
  const neutral = home.elo - away.elo;
  let adj = neutral + (RATING_HOME[league] ?? 0);
  const b2b = RATING_B2B[league] ?? 0;
  const tired = (last: string) => { const d = rest(last); return d >= 0 && d < 1.4; };
  const homeTired = tired(home.last), awayTired = tired(away.last);
  if (homeTired) adj -= b2b;
  if (awayTired) adj += b2b;
  // Same rest: home court does not flip a visitor that is better on rating and record.
  if (league === "NBA" && homeTired === awayTired && neutral < 0 && adj >= 0 && winPct(inp.away.record) != null && winPct(inp.home.record) != null && (winPct(inp.away.record) as number) > (winPct(inp.home.record) as number)) {
    adj = neutral;
  }
  const hp0 = winPct(inp.home.record), ap0 = winPct(inp.away.record);
  // A one-win record gap is a toss-up. Home keeps it unless the visitor is 150 points better.
  if (league === "NBA" && hp0 != null && ap0 != null && Math.abs(hp0 - ap0) < 0.05 && Math.abs(neutral) < 150) adj = RATING_HOME.NBA;
  if (league === "NHL") {
    const pts = (r?: string) => {
      const m = r?.match(/(\d+)-(\d+)(?:-(\d+))?/);
      if (!m) return null;
      const w = +m[1], l = +m[2], o = m[3] ? +m[3] : 0;
      const g = w + l + o;
      return g ? (2 * w + o) / (2 * g) : null;
    };
    const hpts = pts(inp.home.record), apts = pts(inp.away.record);
    if (Math.abs(neutral) < 15) adj = neutral;
    if (hpts != null && apts != null && apts > hpts && Math.abs(neutral) < 25) adj = -Math.abs(neutral) - 1;
  }
  const side: Side = adj >= 0 ? "home" : "away";
  const better = side === "home" ? inp.home.name : inp.away.name;
  add(side, Math.round(Math.abs(adj) / 40 * 100) / 100, "Records", `Team rating — ${better} ${Math.abs(Math.round(adj))} points clear`);
  return true;
}
const winPct = (r?: string) => {
  const m = r?.match(/(\d+)-(\d+)/); if (!m) return null;
  const w = +m[1], l = +m[2]; return w + l ? w / (w + l) : null;
};
const parseDob = (s?: string) => { const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? [+m[1], +m[2], +m[3]] as const : null; };

const ENVIRONMENT_REASON = /team rating|better record gap|record margin|recent form gap|home and road gap|back to back|injury count|head to head gap|home field/i;
export function isEnvironmentVote(vote: Vote): boolean {
  return vote.layer === "Records" && ENVIRONMENT_REASON.test(vote.reason);
}

/** A strong live sports-context edge cannot be overturned by correlated esoteric votes. */
export function capEsotericAgainstEnvironment(votes: Vote[], mode: "learned" | "backup" = "learned"): { side: Side; scaled: number } | null {
  if (mode === "backup") return null;
  const environmentHome = votes.filter(vote => vote.side === "home" && isEnvironmentVote(vote)).reduce((sum, vote) => sum + Math.max(0, vote.weight), 0);
  const environmentAway = votes.filter(vote => vote.side === "away" && isEnvironmentVote(vote)).reduce((sum, vote) => sum + Math.max(0, vote.weight), 0);
  if (environmentHome === environmentAway) return null;
  const side: Side = environmentHome > environmentAway ? "home" : "away";
  const opposingSide = side === "home" ? "away" : "home";
  const environmentEdge = Math.abs(environmentHome - environmentAway);
  if (environmentEdge < 3) return null;
  const supportingEsoteric = votes
    .filter(vote => vote.side === side && !isEnvironmentVote(vote))
    .reduce((sum, vote) => sum + Math.max(0, vote.weight), 0);
  const opposingEsotericVotes = votes.filter(vote => vote.side === opposingSide && !isEnvironmentVote(vote) && vote.weight > 0);
  const opposingEsoteric = opposingEsotericVotes.reduce((sum, vote) => sum + vote.weight, 0);
  const maximumOpposition = environmentEdge + supportingEsoteric;
  if (opposingEsoteric <= maximumOpposition || opposingEsoteric === 0) return null;

  const factor = maximumOpposition / opposingEsoteric;
  for (const vote of opposingEsotericVotes) {
    vote.weight *= factor;
    vote.appliedWeight = vote.weight;
    vote.weightMultiplier = (vote.weightMultiplier ?? 1) * factor;
    vote.reason += ` — reduced because game-context signals favor ${side}`;
  }
  return { side, scaled: opposingEsotericVotes.length };
}

function isAstrologySignal(vote: Vote): boolean {
  return vote.layer === "Chinese zodiac" ||
    /\b(western astrology|western sign|astrology|zodiac|moon|planet|aspect|ascendant|sun sign)\b/i.test(vote.reason);
}

function isNumerologySignal(vote: Vote): boolean {
  // Colorology is a lower-priority supporting layer; it must not enlarge the
  // numerology edge used to suppress opposing astrology votes.
  if (vote.layer === "Colors") return false;
  // The user's hierarchy places full gematria last; it cannot count as core
  // numerology when limiting Chinese/planetary signals.
  if (vote.signalId === "Number pairs/learned-screenshot-gematria" ||
    /\b(gematria|(?:four|five)-cipher|letterology)\b/i.test(vote.reason)) return false;
  if (isAstrologySignal(vote)) return false;
  return vote.layer === "Game-day energy" ||
    vote.layer === "Team core" ||
    vote.layer === "Number pairs" ||
    /\b(life path|personal (year|month|day|week|hour)|universal (year|month|day)|birthday|birth date|lucky number|master number|all-record vibration|numerology)\b/i.test(vote.reason);
}

/** Learned numerology keeps its lead when opposing astrology signals conflict. */
export function capAstrologyAgainstNumerology(
  votes: Vote[],
  mode: "learned" | "backup" = "learned",
): { side: Side; scaled: number } | null {
  if (mode === "backup") return null;

  const numeric = { home: 0, away: 0 };
  for (const vote of votes) {
    if (isNumerologySignal(vote)) numeric[vote.side] += Math.max(0, vote.weight);
  }
  if (numeric.home === numeric.away) return null;

  const side: Side = numeric.home > numeric.away ? "home" : "away";
  const opposition: Side = side === "home" ? "away" : "home";
  const numericEdge = Math.abs(numeric.home - numeric.away);
  const opposingAstrology = votes.filter(
    vote => vote.side === opposition && isAstrologySignal(vote) && vote.weight > 0,
  );
  const astrologyTotal = opposingAstrology.reduce((sum, vote) => sum + vote.weight, 0);
  const allowedOpposition = Math.max(0, numericEdge - 0.01);
  if (!astrologyTotal || astrologyTotal <= allowedOpposition) return null;

  const factor = allowedOpposition / astrologyTotal;
  for (const vote of opposingAstrology) {
    vote.weight *= factor;
    vote.appliedWeight = vote.weight;
    vote.weightMultiplier = (vote.weightMultiplier ?? 1) * factor;
    vote.reason += ` — limited because numerology favors ${side}`;
  }
  return { side, scaled: opposingAstrology.length };
}

/** Numerology supersedes records/stats: when numerology leads, opposing Records cannot flip the pick. */
export function capRecordsAgainstNumerology(
  votes: Vote[],
  mode: "learned" | "backup" = "learned",
): { side: Side; scaled: number } | null {
  if (mode === "backup") return null;

  const numeric = { home: 0, away: 0 };
  for (const vote of votes) {
    if (isNumerologySignal(vote)) numeric[vote.side] += Math.max(0, vote.weight);
  }
  if (numeric.home === numeric.away) return null;

  const side: Side = numeric.home > numeric.away ? "home" : "away";
  const opposition: Side = side === "home" ? "away" : "home";
  const numericEdge = Math.abs(numeric.home - numeric.away);
  if (numericEdge < 3) return null;
  const supportingOther = votes
    .filter(vote => vote.side === side && !isNumerologySignal(vote) && vote.layer !== "Colors")
    .reduce((sum, vote) => sum + Math.max(0, vote.weight), 0);
  const opposingAstrology = votes
    .filter(vote => vote.side === opposition && isAstrologySignal(vote) && vote.weight > 0)
    .reduce((sum, vote) => sum + vote.weight, 0);
  const opposingRecords = votes.filter(
    vote => vote.side === opposition && vote.layer === "Records" && vote.weight > 0,
  );
  const recordsTotal = opposingRecords.reduce((sum, vote) => sum + vote.weight, 0);
  const allowedRecords = Math.max(0, numericEdge + supportingOther - opposingAstrology - 0.01);
  if (!recordsTotal || recordsTotal <= allowedRecords) return null;

  const factor = allowedRecords / recordsTotal;
  for (const vote of opposingRecords) {
    vote.weight *= factor;
    vote.appliedWeight = vote.weight;
    vote.weightMultiplier = (vote.weightMultiplier ?? 1) * factor;
    vote.reason += ` — limited because numerology supersedes records (${side})`;
  }
  return { side, scaled: opposingRecords.length };
}

/** Colors can support a stronger side but cannot create or reverse the primary edge. */
export function capColorSupportBelowPrimarySignals(votes: Vote[]): { side: Side | null; changed: number } | null {
  const total = (side: Side, colors: boolean) => votes
    .filter(vote => vote.side === side && (vote.layer === "Colors") === colors)
    .reduce((sum, vote) => sum + Math.max(0, vote.weight), 0);
  const homePrimary = total("home", false), awayPrimary = total("away", false);
  const gap = Math.abs(homePrimary - awayPrimary);
  if (gap < 1e-9) {
    let changed = 0;
    for (const vote of votes) {
      if (vote.layer !== "Colors" || vote.weight <= 0) continue;
      vote.weight = 0;
      vote.appliedWeight = 0;
      vote.weightMultiplier = 0;
      changed++;
    }
    return changed ? { side: null, changed } : null;
  }
  const side: Side = homePrimary > awayPrimary ? "home" : "away";
  const opposingSide: Side = side === "home" ? "away" : "home";
  const support = total(side, true);
  const opposition = total(opposingSide, true);
  const allowedOpposition = support + Math.max(0, gap - 0.0001);
  if (opposition <= allowedOpposition || opposition <= 0) return null;
  const factor = allowedOpposition / opposition;
  let changed = 0;
  for (const vote of votes) {
    if (vote.layer !== "Colors" || vote.side !== opposingSide || vote.weight <= 0) continue;
    vote.weight *= factor;
    vote.appliedWeight = vote.weight;
    vote.weightMultiplier = (vote.weightMultiplier ?? 1) * factor;
    changed++;
  }
  return changed ? { side, changed } : null;
}

function coreStrength(r: TeamRead): number {
  if (!r.lp) return 0;
  if (r.lp.compound === 28 || r.foundedDay?.compound === 28) return 3;
  if ([8, 1, 11, 22, 33].includes(r.lp.reduced)) return 2;
  return 1;
}

/** Championship rules are displayed as user-requested alerts; they do not change the pick. */
export function championshipAlerts(p: VotePerson, league?: string, universalDay?: number, candidateMethod = false): string[] {
  const out: string[] = [];
  if (league === "NFL" && p.role === "quarterback" && universalDay === 9)
    out.push(`Championship alert: ${p.name} is a quarterback on a pure 9 Universal Day`);
  const d = parseDob(p.dob); if (!d) return out;
  const lp = candidateMethod
    ? candidateSportsLifePath(d[0], d[1], d[2], chineseYear(d[0], d[1], d[2]) === "Snake")
    : lifePath(d[0], d[1], d[2]);
  const sg = chineseSign(d[0], d[1], d[2]);
  if (league === "NFL" && p.role === "quarterback") {
    if (lp.reduced === 9) out.push(`Championship alert: Never bet on ${p.name} (9 Life Path QB) to win the Super Bowl`);
    if (["Cat", "Goat", "Tiger"].includes(sg)) out.push(`Championship alert: Never bet on ${p.name} (${sg}-year QB) to win the Super Bowl`);
  }
  if (league === "NBA" && lp.reduced === 9) out.push(`Championship alert: Never bet on ${p.name} (9 Life Path) to win the title`);
  return out;
}

/** Active sports scorer: removed factors cannot enter through weights, replay, or props. */
export function runVotes(inp: VoteInput): VoteResult {
  const ud = lifePath(inp.year, inp.month, inp.day), dom = dayEnergy(inp.day);
  const uy: Num = { compound: sumDigits(inp.year), reduced: reduceNum(sumDigits(inp.year)) };
  const um: Num = { compound: uy.reduced + inp.month, reduced: reduceNum(uy.reduced + inp.month) };
  const yearSign = chineseSign(inp.year, inp.month, inp.day), monthSign = chineseMonthSign(inp.month, inp.day);
  const votes: Vote[] = [], entities: EntityProfile[] = [], missing: string[] = [];
  const notes = [`Universal Day ${fmt(ud)}: ${SPORTS_DAY_MOOD[ud.reduced] ?? "Mixed energy"}. Secondary ${fmt(dom)}: ${SPORTS_DAY_MOOD[dom.reduced] ?? "Mixed energy"}.`,
    `Universal Month ${fmt(um)} · Universal Year ${fmt(uy)}`, OFFICIATING_UNCERTAINTY];
  const other = (s: Side): Side => s === "home" ? "away" : "home";
  const add = (side: Side, weight: number, layer: Step, id: string, reason: string, priority: number) => {
    const v: Vote = { side, weight, baseWeight: weight, layer, reason, signalId: `${layer}/kept-${id}`, priority, eventKey: `${side}:${id}:${reason}` };
    const fit = inp.weightMode === "raw" ? { multiplier: 1, source: "raw" as const } : calibratedWeightDetails(inp.league, v, inp.codeMode ?? "learned", inp.weightProfileOverride);
    // Negative/nonfinite weights cannot invert the supplied rule meanings.
    v.weightMultiplier = Number.isFinite(fit.multiplier) ? Math.max(0, fit.multiplier) : 1;
    v.weightSource = fit.source; v.weight *= v.weightMultiplier; v.appliedWeight = v.weight;
    votes.push(v);
  };
  const reads: Record<Side, TeamRead> = {
    home: { name: pythagoreanValue(inp.home.name), enemyYear: false, hits: [] },
    away: { name: pythagoreanValue(inp.away.name), enemyYear: false, hits: [] },
  };
  const profile = (side: Side | "venue", role: string, name: string, date?: readonly [number, number, number], founding = false) => {
    const e: EntityProfile = { side, role, name };
    if (date) {
      const [y,m,d] = date, cycles = sportsCycles(m,d,inp.year,inp.month,inp.day);
      Object.assign(e, { date: `${String(m).padStart(2,"0")}/${String(d).padStart(2,"0")}/${y}`, lp: (founding ? foundingPath : lifePath)(y,m,d), secondary: dayEnergy(d), dayEnergy: dayEnergy(d),
        yearSign: chineseSign(y,m,d), monthSign: chineseMonthSign(m,d), lucky: luckyNumber(y,m), py: { compound: cycles.py.compound, reduced: cycles.py.root }, pm: cycles.pm });
    } else missing.push(`${name} ${founding ? "founding" : "birth"} date`);
    entities.push(e); return e;
  };
  // The only explicit directional day rule supplied is 6: home settles in.
  if (!inp.individual && !inp.neutralSite && ud.reduced === 6) add("home", 1, "Game-day energy", "universal-day-six", "Universal Day 6 — steady; home side settles in (tempo, not a score)", 0);
  for (const side of ["home", "away"] as const) {
    const t = inp[side], team = profile(side, inp.individual ? "Fighter" : "Team", t.name, t.founded, !inp.individual);
    reads[side].lp = team.lp; reads[side].foundedDay = team.secondary; reads[side].sign = team.yearSign;
    reads[side].enemyYear = !!team.yearSign && signRelation(team.yearSign, yearSign) === "enemy";
    for (const p of t.people) profile(side, p.role, p.name, parseDob(p.dob) ?? undefined);
  }
  const pair = (side: Side, a: Num | undefined, b: Num | undefined, label: string, id: string, priority: number, weight: number) => {
    if (!a || !b) return;
    const key = (n: Num) => n.compound === 28 ? 28 : n.reduced;
    const rel = learnedNumberRelation(key(a), key(b));
    notes.push(`${label}: ${fmt(a)} vs ${fmt(b)} — ${rel}`);
    if (["friend","soulmate","same"].includes(rel)) add(side, weight, "Number pairs", id, `${label}: ${fmt(a)} vs ${fmt(b)} — ${rel}`, priority);
    if (["enemy","worst"].includes(rel)) add(other(side), weight, "Number pairs", id, `${label}: ${fmt(a)} vs ${fmt(b)} — ${rel}`, priority);
  };
  // Like dimensions only: birthday/founding day vs calendar day, year vs year, month vs month.
  for (const e of entities) {
    if (e.side === "venue") continue;
    const side = e.side, roleWeight = /coach|manager|owner|staff/i.test(e.role) ? 0.5 : 1;
    pair(side, e.secondary, dom, `${e.name} secondary day against calendar day`, "secondary-day", 1, roleWeight);
    pair(side, e.py, uy, `${e.name} Personal Year against Universal Year`, "personal-year", 2, roleWeight);
    pair(side, e.pm, um, `${e.name} Personal Month against Universal Month`, "personal-month", 3, roleWeight);
    // Birth/founding Life Paths only compare with other birth/founding Life Paths.
    if (e.role !== "Team" && e.role !== "Fighter") pair(side, e.lp, reads[side].lp, `${e.name} Life Path against own team Life Path`, "lifepath-team", 3, roleWeight);
    pair(side, e.lp, reads[other(side)].lp, `${e.name} Life Path against opponent Life Path`, "lifepath-opponent", 3, roleWeight);
    const birth = e.role === "Team" || e.role === "Fighter" ? inp[side].founded : parseDob(inp[side].people.find(p=>p.name===e.name)?.dob);
    if (birth) {
      const tone = chartTone(birth, [inp.year,inp.month,inp.day]);
      const special = tone === "Fatal" ? { id:"fatal-date", weight:2, side:other(side), label:"Fatal Attraction" } :
        tone === "Challenging" ? { id:"challenging-date", weight:1, side:other(side), label:tone } :
        tone === "Soulmate" ? { id:"soulmate-date", weight:1.5, side, label:tone } :
        tone === "Beneficial" ? { id:"beneficial-date", weight:1, side, label:tone } : null;
      if (special) add(special.side, special.weight*roleWeight, "Number pairs", special.id, `${e.name}: ${special.label} game date`, 3);
    }
    for (const [label,text] of [["name-number",e.name],["first-letter",e.name.match(/[a-z]/i)?.[0]],["first-vowel",e.name.match(/[aeiou]/i)?.[0]]] as const) {
      if (!text) continue;
      const n=pythagoreanValue(text);
      if(n.reduced===dom.reduced) add(side,0.1*roleWeight,"Stars & venue",label,`${e.name} ${label} ${fmt(n)} supports secondary ${fmt(dom)}`,8);
    }
    const sg = e.yearSign;
    if (sg) {
      const opponent = reads[other(side)].sign;
      if (opponent) {
        const rel = signRelation(sg, opponent);
        notes.push(`${e.name} (${sg}) against ${inp[other(side)].name} (${opponent}): ${rel}`);
        if (rel === "friend") add(side, roleWeight, "Chinese zodiac", "opponent-trine", `${e.name} (${sg}) aligns with ${opponent} opponent`, 5);
        if (rel === "enemy") add(other(side), roleWeight, "Chinese zodiac", "opponent-clash", `${e.name} (${sg}) clashes with ${opponent} opponent`, 5);
      }
      const yr = signRelation(sg, yearSign);
      if (yr === "enemy") add(other(side), 4 * roleWeight, "Chinese zodiac", "enemy-year", `${e.name} (${sg}) is in an enemy year (${yearSign}) — lay low`, 4);
      if (yr === "friend") add(side, roleWeight, "Chinese zodiac", "year-trine", `${e.name} (${sg}) aligns with ${yearSign} game year`, 6);
    }
    if (e.monthSign) {
      const rel = signRelation(e.monthSign, monthSign);
      if (rel === "friend") add(side, 0.5 * roleWeight, "Chinese zodiac", "month-trine", `${e.name} Chinese birth/founding month (${e.monthSign}) aligns with ${monthSign} game month`, 6);
      if (rel === "enemy") add(other(side), 0.5 * roleWeight, "Chinese zodiac", "month-clash", `${e.name} Chinese birth/founding month (${e.monthSign}) clashes with ${monthSign} game month`, 6);
    }
    if (e.lucky != null && reduceNum(e.lucky) === dom.reduced) add(side, 0.1 * roleWeight, "Stars & venue", "lucky", `${e.name} Lucky Number ${e.lucky} supports secondary ${fmt(dom)}`, 8);
    const p = inp[side].people.find(p => p.name === e.name);
    if (p?.jersey && /^\d+$/.test(p.jersey) && reduceNum(Number(p.jersey)) === dom.reduced)
      add(side, 0.1, "Stars & venue", "jersey", `${e.name} jersey #${p.jersey} supports secondary ${fmt(dom)}`, 8);
  }
  const hlp = reads.home.lp, alp = reads.away.lp;
  if (hlp && alp) notes.push(`Life Path against Life Path: ${fmt(hlp)} vs ${fmt(alp)}${hlp.reduced === alp.reduced ? " — same energy" : ""}.`);
  const city = profile("venue", "City", inp.city ?? "Host city", inp.cityFounded, true);
  for (const side of ["home", "away"] as const) {
    const lp = reads[side].lp;
    if (lp && city.lp && lp.reduced === city.lp.reduced) add(side, 0.5, "Team core", "city-lifepath", `${inp[side].name} founding Life Path ${fmt(lp)} matches ${city.name} Life Path ${fmt(city.lp)} — Life Path against Life Path`, 7);
    for (const [label, text] of [["name-number", inp[side].name], ["first-letter", inp[side].name.match(/[a-z]/i)?.[0]], ["first-vowel", inp[side].name.match(/[aeiou]/i)?.[0]]] as const) {
      if (!text) continue;
      const n = pythagoreanValue(text);
      notes.push(`${inp[side].name} ${label}: ${fmt(n)}`);
      // Entity seasoning was already scored once above; this is display context only.
    }
  }
  const colors = colorStack({ homeColors: inp.home.colors, awayColors: inp.away.colors,
    dayEnergies: [ud.reduced, dom.reduced], homeCycle: [], awayCycle: [], nineDay: false });
  for (const c of colors.points) add(c.side, c.weight, "Colors", "color-support", c.reason, 8);
  enforceSportsLayerOrder(votes);
  const total = (side: Side) => votes.filter(v => v.side === side).reduce((n,v) => n + v.weight, 0);
  const home = total("home"), away = total("away"), tiebreak = Math.abs(home-away) < 1e-9;
  // Neutral ordering retains the API's required side without claiming a tied game has a real lean.
  const pick: Side = tiebreak ? (inp.home.name.localeCompare(inp.away.name) <= 0 ? "home" : "away") : home > away ? "home" : "away";
  const steps = STEP_ORDER.map(step => {
    const vs = votes.filter(v => v.layer === step), gap = vs.reduce((n,v) => n + (v.side === "home" ? v.weight : -v.weight), 0);
    return { step, label: STEP_LABELS[step], edge: Math.abs(gap) < 1e-9 ? null : gap > 0 ? "home" as const : "away" as const, reason: vs.map(v => v.reason).join(" · ") || (step === "Number pairs" ? "No directional Life Path or special-date signal" : "No directional signal in this layer") };
  });
  const noPlay = tiebreak, margin = Math.abs(home-away), positive = home+away;
  const confidence = computeConfidence({ winner: Math.max(home,away), loser: Math.min(home,away), noPlay, alerts: 0, missing: missing.length, tiebreakOnly: tiebreak });
  return { entities, gameDayOfYear: 0, votes, home, away, pick, tiebreak, universalDay: ud, universalMonth: um, universalYear: uy, dayOfMonth: dom, yearSign, monthSign, noPlay, alerts: [], notes, missing, reads, steps, confidence, band: confidenceBand(confidence),
    audit: { pickedVoteShare: positive ? Math.round(100*Math.max(home,away)/positive) : 50, margin, signalCount: votes.length, activeSignalCount: votes.filter(v=>v.weight>0).length,
      agreeingCategories: steps.filter(s=>s.edge===pick).length, opposingCategories: steps.filter(s=>s.edge && s.edge!==pick).length, neutralCategories: steps.filter(s=>!s.edge).length, usedTiebreak: tiebreak,
      coreDataCoverage: { available: entities.filter(e=>e.date).length, expected: entities.length }, missingInputs: [...new Set(missing)], duplicateEventGroups: [] },
    flags: { colorHome: votes.filter(v=>v.side==="home" && v.layer==="Colors").reduce((n,v)=>n+v.weight,0), colorAway: votes.filter(v=>v.side==="away" && v.layer==="Colors").reduce((n,v)=>n+v.weight,0), wealth: null, userChart: "", volatility: null, masters: [], record9: [], stadium: [], hour: "", equalMasters: false },
    decision: { margin, threshold: 3, hard: tiebreak ? ["No directional read — pass"] : [], cautions: [OFFICIATING_UNCERTAINTY], volatility: [], bettor: [], powerColor: "", manifestation: null, eclipse: null, lunar: "" } };
}
