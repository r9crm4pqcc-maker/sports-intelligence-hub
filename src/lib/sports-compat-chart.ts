// The user's original number chart, with percentages, applied to sports reads.
// Each row is how that number sees another number: friendly (with a strength %), neutral or enemy.
// Only a solitary 2 is 2; every compound that reduces to 2 reads as 11.

export type ChartRel = -1 | 0 | 1;

interface PercentRow {
  friendly: number[];
  neutral: number[];
  enemy: number[];
}

export const PERCENT_CHART: Record<number, PercentRow> = {
  1: { friendly: [11, 7, 28, 8, 2, 1], neutral: [3, 4, 5, 6, 22, 33], enemy: [9] },
  2: { friendly: [8, 28, 1, 3], neutral: [6, 4, 22, 7, 5, 11, 33, 2], enemy: [9] },
  3: { friendly: [5, 8, 6, 28, 11, 33, 3, 2], neutral: [1, 9, 22, 7], enemy: [4] },
  4: { friendly: [6, 9, 8, 7, 4, 2], neutral: [33, 28, 1, 11, 22], enemy: [5, 3] },
  5: { friendly: [3, 33, 5, 7, 9, 8], neutral: [11, 28, 2, 1], enemy: [22, 4, 6] },
  6: { friendly: [4, 9, 8, 22, 3], neutral: [33, 28, 11, 6, 1], enemy: [7, 5] },
  7: { friendly: [11, 28, 1, 5, 4, 22], neutral: [7, 33, 2], enemy: [9, 6, 8] },
  8: { friendly: [1, 28, 2, 6, 5, 22, 4, 3, 33, 8], neutral: [11, 9], enemy: [7] },
  9: { friendly: [4, 5, 6], neutral: [3, 8], enemy: [9, 7, 22, 11, 28, 33, 1, 2] },
  11: { friendly: [7, 1, 3], neutral: [33, 5, 11, 22, 28, 2, 4, 6, 8], enemy: [9] },
  22: { friendly: [8, 6, 7], neutral: [22, 28, 11, 33, 1, 2, 3, 4], enemy: [5, 9] },
  28: { friendly: [1, 8, 7, 28, 2, 3], neutral: [4, 6, 22, 33, 5, 11], enemy: [9] },
  33: { friendly: [8, 5, 3], neutral: [4, 6, 11, 33, 28, 22, 1, 2, 7], enemy: [9] },
};

/** Friendly strength per pair; a friendly pair not listed here is 80%. */
const FRIENDLY_PERCENT: Record<string, number> = {
  "1-11": 93, "1-7": 90, "2-8": 85, "3-5": 91, "3-8": 88, "4-6": 96, "5-3": 91, "5-33": 85, "5-5": 85,
  "6-4": 96, "7-11": 99, "7-28": 93, "7-1": 90, "11-7": 99, "11-1": 93, "22-8": 85,
  "28-1": 93, "28-8": 86, "33-8": 90, "33-5": 85,
};
export const NEUTRAL_PERCENT = 50;
export const ENEMY_PERCENT = 15;
const FRIENDLY_DEFAULT = 80;

/** Optional extra for the head-to-head tier only. Off: the percentage chart alone is read. */
export const chartOptions = { winListTiebreak: false };

/** Who-beats-whom list kept from the earlier sports chart; only read when chartOptions.winListTiebreak is on. */
const WIN_LIST: Record<number, { beats: number[]; loses: number[] }> = {
  1: { beats: [6, 7], loses: [8, 28, 9] },
  3: { beats: [1, 3, 6, 7], loses: [9] },
  4: { beats: [6], loses: [11, 28, 33, 9] },
  5: { beats: [11, 33], loses: [4, 9] },
  6: { beats: [3], loses: [1, 4, 8, 9] },
  7: { beats: [11, 8, 28], loses: [9, 6] },
  8: { beats: [1, 9, 6], loses: [7] },
  9: { beats: [3, 4, 6, 1], loses: [8, 28, 33] },
  11: { beats: [4, 7, 1], loses: [] },
  22: { beats: [4, 8], loses: [9, 5] },
  28: { beats: [4, 9, 1], loses: [] },
  33: { beats: [9, 4, 11, 5], loses: [6] },
};

/** 28 stays whole; everything else uses its reduced value (masters already kept, compound 2 already 11). */
export function chartKey(n: { compound: number; reduced: number } | undefined | null): number | null {
  if (!n || !Number.isFinite(n.reduced)) return null;
  return n.compound === 28 ? 28 : n.reduced;
}

export interface ChartRead {
  rel: ChartRel;
  percent: number;
  word: "friendly" | "neutral" | "enemy";
}

/** How `a` sees `b` on the percentage chart. Missing numbers read neutral. */
export function chartRead(a: number | null | undefined, b: number | null | undefined): ChartRead {
  const neutral: ChartRead = { rel: 0, percent: NEUTRAL_PERCENT, word: "neutral" };
  if (a == null || b == null) return neutral;
  const row = PERCENT_CHART[a];
  if (!row) return neutral;
  if (row.friendly.includes(b)) return { rel: 1, percent: FRIENDLY_PERCENT[`${a}-${b}`] ?? FRIENDLY_PERCENT[`${b}-${a}`] ?? FRIENDLY_DEFAULT, word: "friendly" };
  if (row.enemy.includes(b)) return { rel: -1, percent: ENEMY_PERCENT, word: "enemy" };
  return neutral;
}

/** A Life Path on a day: friendly +1, neutral 0, enemy -1. */
export function dayRel(lp: number | null, day: number | null): ChartRel {
  return chartRead(lp, day).rel;
}
/** A Life Path on a day as a percentage: friendly 80–99, neutral 50, enemy 15. */
export function dayPercent(lp: number | null, day: number | null): number {
  return chartRead(lp, day).percent;
}

function winListRel(a: number, b: number): ChartRel {
  const row = WIN_LIST[a], other = WIN_LIST[b];
  let score = 0;
  if (row?.beats.includes(b)) score += 1;
  if (row?.loses.includes(b)) score -= 1;
  if (other?.beats.includes(a)) score -= 1;
  if (other?.loses.includes(a)) score += 1;
  return score > 0 ? 1 : score < 0 ? -1 : 0;
}

/**
 * Head-to-head: +1 when `a` reads `b` at a higher percentage than `b` reads `a`.
 * The chart is mutual for almost every pair, so most matchups come back even and the next tier decides.
 */
export function matchupRel(a: number | null, b: number | null): ChartRel {
  if (a == null || b == null) return 0;
  const mine = chartRead(a, b).percent, theirs = chartRead(b, a).percent;
  if (mine !== theirs) return mine > theirs ? 1 : -1;
  return chartOptions.winListTiebreak ? winListRel(a, b) : 0;
}

export function relWord(rel: ChartRel): "friendly" | "neutral" | "enemy" {
  return rel > 0 ? "friendly" : rel < 0 ? "enemy" : "neutral";
}
