import { readNamedStorage } from "./named-storage";
// Ordered decode. No weights. Every game gets a pick. Layers run in a fixed order;
// the first layer that separates the two teams decides the pick. No PASS.

import { reduce, digitSum, calcPersonalYear, calcPersonalDay, calcPersonalMonth, calcUniversalDay } from "./numerology";
import { compat, colorFit } from "./number-compatibility";

export type Side = "home" | "away";
export type Rel = -1 | 0 | 1; // enemy, neutral, friendly

export interface TeamProfile {
  name: string;
  /** Founding date, [year, month, day]. */
  founded: [number, number, number];
  /** Lucky number (optional). */
  luckyNumber?: number;
  /** Jersey number (optional). */
  jersey?: number;
  /** Team color name, e.g. "red" (optional). */
  color?: string;
}

export interface GameInput {
  id: string;
  /** Game date, [year, month, day]. */
  date: [number, number, number];
  home: TeamProfile;
  away: TeamProfile;
}

export interface LayerVote {
  layer: string;
  side: Side | null;
  reason: string;
}

export interface DecodeResult {
  pick: Side;
  decider: string;
  confidence: "Strong" | "Good" | "Lean";
  votes: LayerVote[];
}

/** Chinese zodiac: Rat is 0. */
const ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
const CLASH: [number, number][] = [[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]];
const HARMONY: [number, number][] = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];

export function animalOfYear(year: number): number {
  return (((year - 4) % 12) + 12) % 12;
}

function pairRel(pairs: [number, number][], a: number, b: number): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/** Life path against the universal day is first. Personal year is last and does not decide ahead of it. */
export const LAYER_ORDER = [
  "Universal day",
  "Personal day",
  "Personal month",
  "Chinese enemy year",
  "Founding date",
  "Lucky number",
  "Colors",
  "Jersey",
  "Personal year",
] as const;
export type LayerName = (typeof LAYER_ORDER)[number];

function numberRel(teamNumber: number, gameNumber: number): Rel {
  const r = compat(teamNumber, gameNumber).rel;
  return r === "friendly" ? 1 : r === "enemy" ? -1 : 0;
}

/** Compare the two teams on one number layer: friendly beats neutral beats enemy. */
function compareNumber(
  layer: LayerName,
  homeNum: number,
  awayNum: number,
  gameNum: number,
): LayerVote {
  const h = numberRel(homeNum, gameNum);
  const a = numberRel(awayNum, gameNum);
  if (h === a) return { layer, side: null, reason: `tie (${h})` };
  const side: Side = h > a ? "home" : "away";
  return { layer, side, reason: `${side} ${h > a ? "friendly" : "enemy"} to ${gameNum}` };
}

function teamLife(t: TeamProfile): number {
  const [y, m, d] = t.founded;
  return reduce(digitSum(m) + digitSum(d) + digitSum(y));
}

function chineseVote(game: GameInput): LayerVote {
  const gameAnimal = animalOfYear(game.date[0]);
  const h = animalOfYear(game.home.founded[0]);
  const a = animalOfYear(game.away.founded[0]);
  const hClash = pairRel(CLASH, h, gameAnimal);
  const aClash = pairRel(CLASH, a, gameAnimal);
  // Enemy clash is decisive on its own. Harmony only breaks a tie.
  if (hClash !== aClash) {
    const side: Side = hClash ? "away" : "home";
    return { layer: "Chinese enemy year", side, reason: `${ANIMALS[hClash ? h : a]} clashes ${ANIMALS[gameAnimal]} (${side === "home" ? game.away.name : game.home.name} clear)` };
  }
  const hHarm = pairRel(HARMONY, h, gameAnimal);
  const aHarm = pairRel(HARMONY, a, gameAnimal);
  if (hHarm !== aHarm) {
    const side: Side = hHarm ? "home" : "away";
    return { layer: "Chinese enemy year", side, reason: `harmony with ${ANIMALS[gameAnimal]}` };
  }
  return { layer: "Chinese enemy year", side: null, reason: "no clash or harmony difference" };
}

/** Run every layer in order. Returns the pick. There is no PASS. */
export function decodeGame(game: GameInput, order: readonly LayerName[] = LAYER_ORDER): DecodeResult {
  const [gy, gm, gd] = game.date;
  const ud = calcUniversalDay(gy, gm, gd).reduced;
  const hFounded = game.home.founded;
  const aFounded = game.away.founded;
  const hPY = calcPersonalYear(hFounded[1], hFounded[2], gm, gd, gy).reduced;
  const aPY = calcPersonalYear(aFounded[1], aFounded[2], gm, gd, gy).reduced;
  const hPD = calcPersonalDay(hFounded[1], hFounded[2], gm, gd, gy).reduced;
  const aPD = calcPersonalDay(aFounded[1], aFounded[2], gm, gd, gy).reduced;
  const hPM = calcPersonalMonth(hPY, gm).reduced;
  const aPM = calcPersonalMonth(aPY, gm).reduced;

  const votes: LayerVote[] = [];
  votes.push(compareNumber("Universal day", teamLife(game.home), teamLife(game.away), ud));
  votes.push(compareNumber("Personal day", hPD, aPD, ud));
  votes.push(compareNumber("Personal year", hPY, aPY, ud));
  votes.push(compareNumber("Personal month", hPM, aPM, ud));
  votes.push(chineseVote(game));
  votes.push(compareNumber("Founding date", reduce(digitSum(hFounded[2])), reduce(digitSum(aFounded[2])), ud));

  // Seasoning only: lucky number, colors, jersey.
  if (game.home.luckyNumber != null && game.away.luckyNumber != null) {
    votes.push(compareNumber("Lucky number", reduce(game.home.luckyNumber), reduce(game.away.luckyNumber), ud));
  } else {
    votes.push({ layer: "Lucky number", side: null, reason: "not provided" });
  }
  const hc = game.home.color ? colorFit(game.home.color, ud) : 0;
  const ac = game.away.color ? colorFit(game.away.color, ud) : 0;
  votes.push(hc === ac ? { layer: "Colors", side: null, reason: `tie (${hc})` } : { layer: "Colors", side: hc > ac ? "home" : "away", reason: "color fit" });
  if (game.home.jersey != null && game.away.jersey != null) {
    votes.push(compareNumber("Jersey", reduce(game.home.jersey), reduce(game.away.jersey), ud));
  } else {
    votes.push({ layer: "Jersey", side: null, reason: "not provided" });
  }

  // First layer in the stored order that separates the teams decides.
  let decider: LayerVote | undefined;
  for (const name of order) {
    const v = votes.find(x => x.layer === name && x.side !== null);
    if (v) { decider = v; break; }
  }
  if (!decider) {
    return { pick: "home", decider: "no separation (home default)", confidence: "Lean", votes };
  }
  const idx = order.indexOf(decider.layer as LayerName);
  const confidence = idx <= 3 ? "Strong" : idx <= 5 ? "Good" : "Lean";
  return { pick: decider.side as Side, decider: decider.layer, confidence, votes };
}

// ─── Result log, lessons, and layer accuracy ──────────────────────────────────

export interface LoggedGame {
  id: string;
  date: string;
  home: string;
  away: string;
  pick: Side;
  decider: string;
  confidence: DecodeResult["confidence"];
  votes: LayerVote[];
  actual?: Side;
  correct?: boolean;
  lesson?: string;
  /** false = you excluded this game from learning. Default: included. */
  included?: boolean;
}

export interface LearningStore {
  games: LoggedGame[];
  /** Current layer order used for picks. Starts as LAYER_ORDER. */
  order: LayerName[];
  /** Off by default. Turn on only after you have reviewed the lessons for a while. */
  autoReorder: boolean;
  /** Reorder history, one line per change. */
  changes: string[];
}

export const emptyStore = (): LearningStore => ({ games: [], order: [...LAYER_ORDER], autoReorder: false, changes: [] });

export function recordPick(store: LearningStore, game: GameInput, result: DecodeResult): LoggedGame {
  const existing = store.games.find(g => g.id === game.id);
  if (existing) return existing;
  const row: LoggedGame = {
    id: game.id,
    date: game.date.join("-"),
    home: game.home.name,
    away: game.away.name,
    pick: result.pick,
    decider: result.decider,
    confidence: result.confidence,
    votes: result.votes,
  };
  store.games.push(row);
  return row;
}

/** Enter the real winner. Writes a lesson that names the layers which favored the actual winner. */
export function recordResult(store: LearningStore, id: string, actual: Side): LoggedGame | undefined {
  const g = store.games.find(x => x.id === id);
  if (!g || g.actual) return g;
  g.actual = actual;
  g.correct = g.pick === actual;
  const rightLayers = g.votes.filter(v => v.side === actual).map(v => v.layer);
  const wrongLayers = g.votes.filter(v => v.side && v.side !== actual).map(v => v.layer);
  const winner = actual === "home" ? g.home : g.away;
  if (g.correct) {
    g.lesson = `Right: ${g.decider} decided, ${winner} won.`;
  } else {
    const later = rightLayers.filter(l => LAYER_ORDER.indexOf(l as LayerName) > LAYER_ORDER.indexOf(g.decider as LayerName));
    g.lesson =
      `Missed: ${g.decider} picked ${g.pick === "home" ? g.home : g.away}, ${winner} won. ` +
      (later.length ? `Layers that favored ${winner} but were overruled: ${later.join(", ")}. ` : "No later layer favored the winner. ") +
      (wrongLayers.length ? `Layers that favored the loser: ${wrongLayers.join(", ")}.` : "");
  }
  return g;
}

export interface LayerStat {
  layer: string;
  decided: number;
  correct: number;
  hitRate: number | null;
  /** Times this layer's side matched the real winner, whether or not it decided. */
  matchedWinner: number;
  votes: number;
}

export function layerStats(store: LearningStore): LayerStat[] {
  return LAYER_ORDER.map(layer => {
    const scored = store.games.filter(g => g.actual);
    const decided = scored.filter(g => g.decider === layer);
    const correct = decided.filter(g => g.correct).length;
    const votes = scored.flatMap(g => g.votes.filter(v => v.layer === layer && v.side));
    const matchedWinner = scored.filter(g => g.votes.some(v => v.layer === layer && v.side === g.actual)).length;
    return {
      layer,
      decided: decided.length,
      correct,
      hitRate: decided.length ? correct / decided.length : null,
      matchedWinner,
      votes: votes.length,
    };
  });
}

/** Learns from results. Proposes a new order when the data is strong enough. Applies it only when autoReorder is on. */
export function reviewOrder(store: LearningStore, minSample = 30): string[] {
  const stats = layerStats(store);
  const sized = stats.filter(s => s.votes >= minSample);
  if (!sized.length) return [];
  const ranked = [...sized].sort((a, b) => (b.matchedWinner / b.votes) - (a.matchedWinner / a.votes));
  const proposal = ranked.map(s => `${s.layer} ${(s.matchedWinner / s.votes * 100).toFixed(0)}% over ${s.votes} votes`);
  if (store.autoReorder) {
    const next = ranked.map(s => s.layer as LayerName).filter((layer): layer is LayerName => layer !== "Personal year");
    const rest = store.order.filter(l => l !== "Personal year" && !next.includes(l));
    const before = store.order.join(" > ");
    store.order = [...next, ...rest, "Personal year"];
    store.changes.push(`${before}  =>  ${store.order.join(" > ")}  (${proposal.join("; ")})`);
  }
  return proposal;
}

// ─── Browser storage for the learning log ─────────────────────────────────────

const STORE_KEY = "sauce-ordered-decode-v1";

export function loadOrderedStore(): LearningStore {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = readNamedStorage(STORE_KEY);
    return raw ? { ...emptyStore(), ...(JSON.parse(raw) as Partial<LearningStore>) } : emptyStore();
  } catch {
    return emptyStore();
  }
}

export function saveOrderedStore(store: LearningStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Storage full or blocked: picks still show, they just aren't logged.
  }
}

// ─── Team learning (fallback only) ────────────────────────────────────────────
// Rules never change. Team records are used for one thing: when no layer separates
// the two teams, the side whose team has the better logged record in the included
// games is picked. A team needs at least MIN_GAMES scored games to count.

export const MIN_GAMES = 5;

export function setIncluded(store: LearningStore, id: string, included: boolean): void {
  const g = store.games.find(x => x.id === id);
  if (g) g.included = included;
}

export function teamRecords(store: LearningStore): Record<string, { hits: number; done: number }> {
  const out: Record<string, { hits: number; done: number }> = {};
  for (const g of store.games) {
    if (!g.actual || g.included === false) continue;
    const pickedTeam = g.pick === "home" ? g.home : g.away;
    const otherTeam = g.pick === "home" ? g.away : g.home;
    const winner = g.actual === "home" ? g.home : g.away;
    for (const t of [pickedTeam, otherTeam]) {
      out[t] ??= { hits: 0, done: 0 };
      out[t].done++;
      if (t === winner) out[t].hits++;
    }
  }
  return out;
}

/** Pick by team record only when no layer separated the teams. Returns null if records are too thin. */
export function fallbackFromRecords(store: LearningStore, game: GameInput): Side | null {
  const rec = teamRecords(store);
  const h = rec[game.home.name], a = rec[game.away.name];
  if (!h || !a || h.done < MIN_GAMES || a.done < MIN_GAMES) return null;
  const hr = h.hits / h.done, ar = a.hits / a.done;
  if (hr === ar) return null;
  return hr > ar ? "home" : "away";
}

/** decodeGame, with the record-based fallback replacing the plain home default. */
export function decodeWithLearning(game: GameInput, store: LearningStore, order: readonly LayerName[] = LAYER_ORDER): DecodeResult {
  const r = decodeGame(game, order);
  if (r.decider !== "no separation (home default)") return r;
  const side = fallbackFromRecords(store, game);
  if (!side) return r;
  return { ...r, pick: side, decider: "no separation → team record", confidence: "Lean" };
}
