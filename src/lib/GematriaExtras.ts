// Extra number facts for the Gematria layer, built from the user's examples:
// area codes, days/weeks from birthdays, primes, "Nth win/loss" counts,
// days left in the year, state admission order.
export interface NumberFact { value: number; label: string }

const DAY = 86400000;
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

export function dayOfYear(y: number, m: number, d: number): number {
  return Math.round((utc(y, m, d) - utc(y, 1, 1)) / DAY) + 1;
}
export function daysLeftInYear(y: number, m: number, d: number): number {
  const total = Math.round((utc(y + 1, 1, 1) - utc(y, 1, 1)) / DAY);
  return total - dayOfYear(y, m, d);
}

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}
/** 199 → 46 (199 is the 46th prime); null if not prime. */
export function primeIndex(n: number): number | null {
  if (!isPrime(n)) return null;
  let c = 0;
  for (let i = 2; i <= n; i++) if (isPrime(i)) c++;
  return c;
}

/** Days from a birthday (month/day/year of birth) to the game, both directions, plus exact-week matches. */
export function birthdayFacts(who: string, birth: { m: number; d: number }, game: { y: number; m: number; d: number }): NumberFact[] {
  const out: NumberFact[] = [];
  const g = utc(game.y, game.m, game.d);
  const prev = utc(utc(game.y, birth.m, birth.d) <= g ? game.y : game.y - 1, birth.m, birth.d);
  const next = utc(utc(game.y, birth.m, birth.d) >= g ? game.y : game.y + 1, birth.m, birth.d);
  const since = Math.round((g - prev) / DAY), until = Math.round((next - g) / DAY);
  for (const [n, dir] of [[since, "since"], [until, "until"]] as const) {
    if (n === 0) continue;
    out.push({ value: n, label: `${n} days ${dir} ${who}'s birthday` });
    if (n % 7 === 0) out.push({ value: n / 7, label: `exactly ${n / 7} weeks ${dir} ${who}'s birthday` });
  }
  return out;
}

export const STATE_ORDER: Record<string, number> = {
  Delaware: 1, Pennsylvania: 2, "New Jersey": 3, Georgia: 4, Connecticut: 5, Massachusetts: 6, Maryland: 7,
  "South Carolina": 8, "New Hampshire": 9, Virginia: 10, "New York": 11, "North Carolina": 12, "Rhode Island": 13,
  Vermont: 14, Kentucky: 15, Tennessee: 16, Ohio: 17, Louisiana: 18, Indiana: 19, Mississippi: 20, Illinois: 21,
  Alabama: 22, Maine: 23, Missouri: 24, Arkansas: 25, Michigan: 26, Florida: 27, Texas: 28, Iowa: 29, Wisconsin: 30,
  California: 31, Minnesota: 32, Oregon: 33, Kansas: 34, "West Virginia": 35, Nevada: 36, Nebraska: 37, Colorado: 38,
  "North Dakota": 39, "South Dakota": 40, Montana: 41, Washington: 42, Idaho: 43, Wyoming: 44, Utah: 45,
  Oklahoma: 46, "New Mexico": 47, Arizona: 48, Alaska: 49, Hawaii: 50,
};

/** Primary area codes by host city. Overlays included; verify before relying on any single code. */
export const AREA_CODES: Record<string, number[]> = {
  Atlanta: [404, 470, 678, 770], Baltimore: [410, 443, 667], Boston: [617, 857], Buffalo: [716], Charlotte: [704, 980],
  Chicago: [312, 773, 872], Cincinnati: [513], Cleveland: [216, 440], Dallas: [214, 469, 972], Arlington: [817, 682],
  Denver: [303, 720], Detroit: [313], "Green Bay": [920], Houston: [713, 281, 832], Indianapolis: [317],
  Jacksonville: [904], "Kansas City": [816], "Las Vegas": [702, 725], "Los Angeles": [213, 310, 323], Inglewood: [310],
  Miami: [305, 786], "Miami Gardens": [305, 786], Minneapolis: [612], Nashville: [615], "New Orleans": [504],
  "New York": [212, 718, 917], "East Rutherford": [201], Orlando: [407, 321], Philadelphia: [215, 267], Phoenix: [602],
  Glendale: [623], Pittsburgh: [412], Seattle: [206], "San Francisco": [415], "Santa Clara": [408], Tampa: [813],
  Washington: [202], Landover: [301], Foxborough: [508], "Orchard Park": [716], Toronto: [416, 647], Oakland: [510],
  "San Antonio": [210], "Oklahoma City": [405], Memphis: [901], Sacramento: [916], Portland: [503], Utah: [801],
  "Salt Lake City": [801], Milwaukee: [414], Brooklyn: [718], Columbus: [614], Raleigh: [919], Newark: [973],
};

export function areaCodeFacts(city: string): NumberFact[] {
  const key = Object.keys(AREA_CODES).find(k => city.toLowerCase().includes(k.toLowerCase()));
  return key ? AREA_CODES[key].map(c => ({ value: c, label: `${key} area code ${c}` })) : [];
}

export interface GameFactsInput {
  date: { y: number; m: number; d: number };
  city?: string; state?: string;
  records?: { team: string; wins: number; losses: number; ties?: number }[];
  people?: { name: string; birth?: { m: number; d: number } }[];
}

/** Every number the Gematria layer should try to match against name ciphers. */
export function collectNumberFacts(i: GameFactsInput): NumberFact[] {
  const f: NumberFact[] = [];
  const { y, m, d } = i.date;
  f.push({ value: daysLeftInYear(y, m, d), label: `${daysLeftInYear(y, m, d)} days left in the year` });
  f.push({ value: dayOfYear(y, m, d), label: `day ${dayOfYear(y, m, d)} of the year` });
  if (i.city) f.push(...areaCodeFacts(i.city));
  if (i.state && STATE_ORDER[i.state]) f.push({ value: STATE_ORDER[i.state], label: `${i.state} is state #${STATE_ORDER[i.state]}` });
  for (const r of i.records ?? []) {
    f.push({ value: r.wins + 1, label: `${r.team} win #${r.wins + 1}` });
    f.push({ value: r.losses + 1, label: `${r.team} loss #${r.losses + 1}` });
    f.push({ value: Number(`${r.wins}${r.losses}`), label: `${r.team} ${r.wins}-${r.losses} record` });
  }
  for (const p of i.people ?? []) if (p.birth) {
    f.push({ value: p.birth.m * 10 + p.birth.d, label: `${p.name} born ${p.birth.m}/${p.birth.d}` });
    f.push(...birthdayFacts(p.name, p.birth, i.date));
  }
  for (const x of [...f]) { const pi = primeIndex(x.value); if (pi) f.push({ value: pi, label: `${x.value} is the ${pi}th prime (${x.label})` }); }
  return f;
}

/** Facts whose number equals any cipher total of any name (or the name's own digit/day count). */
export function matchFacts(facts: NumberFact[], targets: { name: string; value: number }[]) {
  return targets.flatMap(t => facts.filter(f => f.value === t.value).map(f => ({ name: t.name, number: t.value, fact: f.label })));
}
