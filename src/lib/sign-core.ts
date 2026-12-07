import { chineseSignFor } from "./chinese-new-year";
import { compat } from "./number-compatibility";

const MASTERS = new Set([11, 22, 33]);
const sumDigits = (n: number) => String(Math.abs(n)).split("").reduce((a, d) => a + Number(d), 0);

/** Only a pure 2 is 2; any bigger number that reduces to 2 (20, 101, 200…) reads as 11. */
export function reduceNum(n: number): number {
  let x = n;
  while (x > 9 && !MASTERS.has(x)) x = sumDigits(x);
  return x === 2 && Math.abs(n) !== 2 ? 11 : x;
}

export interface Num { compound: number; reduced: number }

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

export const dayEnergy = (d: number): Num => ({ compound: d, reduced: reduceNum(d) });
export const ord = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
export const fmt = (n: Num) => (n.compound === n.reduced ? `${n.reduced}` : `${n.compound}/${n.reduced}`);

export function numberRelation(a: number, b: number): "worst" | "enemy" | "soulmate" | "friend" | "same" | "neutral" {
  const p = (x: number, y: number) => (a === x && b === y) || (a === y && b === x);
  if (p(1, 9)) return "worst";
  if (p(3, 4)) return "enemy";
  if (p(7, 11)) return "soulmate";
  if (p(3, 5) || p(3, 7)) return "friend";
  if (a === b) return "same";
  const x = compat(a, b).rel, y = compat(b, a).rel;
  if (x === "enemy" || y === "enemy") return "enemy";
  if (x === "friendly") return "friend";
  return "neutral";
}

export const SIGNS = ["Rat", "Ox", "Tiger", "Cat", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"] as const;
export type Sign = typeof SIGNS[number];
export const chineseSign = (year: number, month?: number, day?: number): Sign => chineseSignFor(year, month, day);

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
  if (TRINES.some((t) => t.includes(a) && t.includes(b))) return "friend";
  if ((a === "Rat" && b === "Ox") || (a === "Ox" && b === "Rat")) return "friend";
  return "neutral";
}

export function signBond(a: Sign, b: Sign): "soulmates" | "best friends" | null {
  if ((a === "Rat" && b === "Ox") || (a === "Ox" && b === "Rat")) return "soulmates";
  if ((a === "Horse" && b === "Dog") || (a === "Dog" && b === "Horse")) return "best friends";
  return null;
}

const SECRET_FRIEND: Record<Sign, Sign> = { Rat: "Ox", Ox: "Rat", Tiger: "Pig", Pig: "Tiger", Cat: "Dog", Dog: "Cat", Dragon: "Rooster", Rooster: "Dragon", Snake: "Monkey", Monkey: "Snake", Horse: "Goat", Goat: "Horse" };
const SECRET_ENEMY: Record<Sign, Sign> = { Rat: "Goat", Goat: "Rat", Ox: "Horse", Horse: "Ox", Tiger: "Snake", Snake: "Tiger", Cat: "Dragon", Dragon: "Cat", Monkey: "Pig", Pig: "Monkey", Rooster: "Dog", Dog: "Rooster" };

export function secretRelation(a: Sign, b: Sign): "secret-friend" | "secret-enemy" | null {
  if (a === b) return null;
  if (SECRET_FRIEND[a] === b) return "secret-friend";
  if (SECRET_ENEMY[a] === b) return "secret-enemy";
  return null;
}
