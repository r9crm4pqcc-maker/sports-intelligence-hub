// Winner grading for saved Learned Code picks.
// A pick is graded only when the user or model made one and the game has a final winner.
// Draws, missing picks and games without a final result are skipped, never counted as misses.

export type GradeRow = {
  id: string;
  league: string;
  date: string;
  pick: "home" | "away" | undefined;
  actual: "home" | "away" | "draw" | null;
};

/** Alias used by src/lib/grade-backtest-history.ts. */
export type GradedRow = GradeRow;

export type LeagueGrade = { league: string; hits: number; total: number; rate: number; low95: number; high95: number };

export type GradeSummary = {
  hits: number;
  total: number;
  skipped: number;
  rate: number;
  interval: { low: number; high: number };
  byLeague: LeagueGrade[];
};

/** Wilson score interval for a proportion. z = 1.96 gives a 95% interval. */
export function wilsonInterval(successes: number, n: number, z = 1.96): { low: number; high: number } {
  if (n <= 0) return { low: 0, high: 0 };
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

export function gradeWinner(rows: GradeRow[]): GradeSummary {
  let hits = 0;
  let total = 0;
  let skipped = 0;
  const leagues = new Map<string, { hits: number; total: number }>();

  for (const row of rows) {
    const gradable = row.pick !== undefined && (row.actual === "home" || row.actual === "away");
    if (!gradable) {
      skipped++;
      continue;
    }
    const hit = row.pick === row.actual;
    total++;
    if (hit) hits++;
    const bucket = leagues.get(row.league) ?? { hits: 0, total: 0 };
    bucket.total++;
    if (hit) bucket.hits++;
    leagues.set(row.league, bucket);
  }

  const byLeague: LeagueGrade[] = [...leagues.entries()]
    .map(([league, b]) => {
      const ci = wilsonInterval(b.hits, b.total);
      return { league, hits: b.hits, total: b.total, rate: b.total ? b.hits / b.total : 0, low95: ci.low, high95: ci.high };
    })
    .sort((a, b) => a.league.localeCompare(b.league));

  return {
    hits,
    total,
    skipped,
    rate: total ? hits / total : 0,
    interval: wilsonInterval(hits, total),
    byLeague,
  };
}
