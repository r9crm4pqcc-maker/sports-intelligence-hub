// Sports number chart supplied by the user: who a Life Path beats head-to-head,
// and which Universal Days help or hurt it. This replaces the relationship chart for sports picks.
// Only a solitary 2 is 2; every compound that reduces to 2 is 11, so the chart has no 2 row.

export type ChartRel = -1 | 0 | 1;

interface ChartRow {
  /** Opponent Life Paths this number beats. */
  friendly: number[];
  neutral: number[];
  /** Opponent Life Paths this number loses to. */
  enemy: number[];
  /** Universal Days that help this number. */
  dayFriendly: number[];
  /** Universal Days that hurt this number. */
  dayEnemy: number[];
}

export const SPORTS_CHART: Record<number, ChartRow> = {
  1: { friendly: [6, 7], neutral: [3, 4, 11], enemy: [8, 28, 9], dayFriendly: [7], dayEnemy: [6, 9] },
  3: { friendly: [1, 3, 6, 7], neutral: [4, 11], enemy: [9], dayFriendly: [3, 6, 7], dayEnemy: [9] },
  4: { friendly: [6], neutral: [1, 3, 7], enemy: [11, 28, 33, 9], dayFriendly: [9], dayEnemy: [11] },
  5: { friendly: [11, 33], neutral: [1, 7, 8], enemy: [4, 9], dayFriendly: [5], dayEnemy: [] },
  6: { friendly: [3], neutral: [], enemy: [1, 4, 8, 9], dayFriendly: [], dayEnemy: [4, 9, 11] },
  7: { friendly: [11, 8, 28], neutral: [3, 4], enemy: [9, 6], dayFriendly: [7], dayEnemy: [] },
  8: { friendly: [1, 9, 6], neutral: [3, 4], enemy: [7], dayFriendly: [11, 5], dayEnemy: [6] },
  9: { friendly: [3, 4, 6, 1], neutral: [7, 11], enemy: [8, 28, 33], dayFriendly: [6], dayEnemy: [7, 11] },
  11: { friendly: [4, 7, 1], neutral: [3, 9], enemy: [], dayFriendly: [5], dayEnemy: [4] },
  22: { friendly: [4, 8], neutral: [1, 7, 11], enemy: [9, 5], dayFriendly: [22], dayEnemy: [] },
  28: { friendly: [4, 9, 1], neutral: [7, 8], enemy: [], dayFriendly: [3, 9, 11], dayEnemy: [4] },
  33: { friendly: [9, 4, 11, 5], neutral: [1, 7, 8], enemy: [6], dayFriendly: [9], dayEnemy: [] },
};

/** 28 stays whole; everything else uses its reduced value (masters already kept, compound 2 already 11). */
export function chartKey(n: { compound: number; reduced: number } | undefined | null): number | null {
  if (!n || !Number.isFinite(n.reduced)) return null;
  return n.compound === 28 ? 28 : n.reduced;
}

/** How a Life Path sits on a Universal Day: named day lists first, then the number lists. */
export function dayRel(lp: number | null, day: number | null): ChartRel {
  if (lp == null || day == null) return 0;
  const row = SPORTS_CHART[lp];
  if (!row) return 0;
  if (row.dayFriendly.includes(day)) return 1;
  if (row.dayEnemy.includes(day)) return -1;
  if (row.friendly.includes(day)) return 1;
  if (row.enemy.includes(day)) return -1;
  return 0;
}

/** Head-to-head: +1 when `a` beats `b` on the chart, -1 when `a` loses to `b`. */
export function matchupRel(a: number | null, b: number | null): ChartRel {
  if (a == null || b == null) return 0;
  const row = SPORTS_CHART[a];
  const other = SPORTS_CHART[b];
  let score = 0;
  if (row?.friendly.includes(b)) score += 1;
  if (row?.enemy.includes(b)) score -= 1;
  if (other?.friendly.includes(a)) score -= 1;
  if (other?.enemy.includes(a)) score += 1;
  return score > 0 ? 1 : score < 0 ? -1 : 0;
}

export function relWord(rel: ChartRel): "friendly" | "neutral" | "enemy" {
  return rel > 0 ? "friendly" : rel < 0 ? "enemy" : "neutral";
}
