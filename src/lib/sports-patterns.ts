// Pattern memory: every finished game is logged as a set of codes per side. The memory counts how
// often each code won, labels it, and feeds strong codes back into future picks. Counts only use
// games dated before the game being read, so a result never grades itself.

export type PatternSide = "home" | "away";

export interface LedgerRow {
  id: string;
  league: string;
  /** ISO date of the game. */
  date: string;
  /** Universal Day key (28 stays whole, compound 2 is 11). */
  ud: number;
  home: string[];
  away: string[];
  winner: PatternSide | "tie";
  total?: number;
  /** Pregame pick and the tier that decided it, when one was recorded. */
  pick?: PatternSide;
  decider?: string;
}

export type PatternStatus = "Lock" | "Edge" | "Neutral" | "Weak" | "Fade" | "Watching";

export interface PatternStat {
  code: string;
  n: number;
  wins: number;
  rate: number;
  /** Rate pulled toward 50% for small samples: (wins + 1) / (n + 2). */
  shrunk: number;
  status: PatternStatus;
}

export interface TotalStat {
  ud: number;
  n: number;
  avg: number;
  /** Games above the league average total. */
  overs: number;
}

export interface PatternMemory {
  league: string;
  games: number;
  stats: Map<string, PatternStat>;
  totals: Map<number, TotalStat>;
  leagueAvgTotal: number | null;
  tiers: Map<string, { n: number; wins: number }>;
}

export const MIN_PATTERN_SAMPLE = 3;

export function patternStatus(n: number, wins: number): PatternStatus {
  if (n < MIN_PATTERN_SAMPLE) return "Watching";
  const shrunk = (wins + 1) / (n + 2);
  const rate = wins / n;
  if (shrunk >= 0.75) return "Lock";
  if (shrunk <= 0.25) return "Fade";
  if (n >= 5 && rate >= 0.65) return "Edge";
  if (n >= 5 && rate <= 0.35) return "Weak";
  return "Neutral";
}

export function buildPatternMemory(rows: LedgerRow[], league: string, before?: string): PatternMemory {
  const counts = new Map<string, { n: number; wins: number }>();
  const totals = new Map<number, { n: number; sum: number; values: number[] }>();
  const tiers = new Map<string, { n: number; wins: number }>();
  let games = 0;
  let totalSum = 0;
  let totalN = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.league !== league || (before && row.date >= before) || seen.has(row.id)) continue;
    seen.add(row.id);
    if (typeof row.total === "number" && Number.isFinite(row.total)) {
      const t = totals.get(row.ud) ?? { n: 0, sum: 0, values: [] };
      t.n += 1;
      t.sum += row.total;
      t.values.push(row.total);
      totals.set(row.ud, t);
      totalSum += row.total;
      totalN += 1;
    }
    if (row.winner === "tie") continue;
    games += 1;
    for (const side of ["home", "away"] as const) {
      for (const code of row[side]) {
        const c = counts.get(code) ?? { n: 0, wins: 0 };
        c.n += 1;
        if (row.winner === side) c.wins += 1;
        counts.set(code, c);
      }
    }
    if (row.pick && row.decider) {
      const t = tiers.get(row.decider) ?? { n: 0, wins: 0 };
      t.n += 1;
      if (row.pick === row.winner) t.wins += 1;
      tiers.set(row.decider, t);
    }
  }
  const leagueAvgTotal = totalN ? totalSum / totalN : null;
  const stats = new Map<string, PatternStat>();
  for (const [code, c] of counts) {
    stats.set(code, { code, n: c.n, wins: c.wins, rate: c.wins / c.n, shrunk: (c.wins + 1) / (c.n + 2), status: patternStatus(c.n, c.wins) });
  }
  const totalStats = new Map<number, TotalStat>();
  for (const [ud, t] of totals) {
    totalStats.set(ud, { ud, n: t.n, avg: t.sum / t.n, overs: leagueAvgTotal == null ? 0 : t.values.filter((v) => v > leagueAvgTotal).length });
  }
  return { league, games, stats, totals: totalStats, leagueAvgTotal, tiers };
}

export interface PatternHit {
  side: PatternSide;
  code: string;
  label: string;
  status: "Lock" | "Fade";
  n: number;
  wins: number;
}

/** Strong codes only: a Lock backs its side, a Fade backs the other side. */
export function patternHits(memory: PatternMemory | null | undefined, home: string[], away: string[]): PatternHit[] {
  if (!memory) return [];
  const hits: PatternHit[] = [];
  for (const [side, codes] of [["home", home], ["away", away]] as const) {
    for (const code of codes) {
      const stat = memory.stats.get(code);
      if (!stat || (stat.status !== "Lock" && stat.status !== "Fade")) continue;
      hits.push({ side, code, label: patternLabel(code), status: stat.status, n: stat.n, wins: stat.wins });
    }
  }
  return hits;
}

/** Net strong codes: positive backs home, negative backs away. */
export function patternNet(hits: PatternHit[]): number {
  let net = 0;
  for (const hit of hits) {
    const forHome = (hit.side === "home") === (hit.status === "Lock");
    net += forHome ? 1 : -1;
  }
  return net;
}

const PART_LABEL: Record<string, (value: string) => string> = {
  venue: (v) => (v === "home" ? "Home team" : "Away team"),
  ud: (v) => `Universal Day ${v}`,
  lp: (v) => `Team Life Path ${v}`,
  "vs-lp": (v) => `against Life Path ${v}`,
  sign: (v) => `${v} franchise`,
  year: (v) => `${v} year`,
  "starter-lp": (v) => `Starter Life Path ${v}`,
  "coach-lp": (v) => `Coach Life Path ${v}`,
  color: (v) => `${v} colors`,
  window: (v) => `${v} kickoff`,
};

export function patternLabel(code: string): string {
  return code
    .split("|")
    .map((part) => {
      const index = part.indexOf(":");
      const key = part.slice(0, index);
      const value = part.slice(index + 1);
      return PART_LABEL[key]?.(value) ?? part;
    })
    .join(" · ");
}

/** How often a tier's pick has held, pulled toward its default until results accumulate. */
export function tierHold(memory: PatternMemory | null | undefined, tier: string, fallback: number): number {
  const seen = memory?.tiers.get(tier);
  const prior = 12;
  const value = seen ? (seen.wins + fallback * prior) / (seen.n + prior) : fallback;
  return Math.max(0.51, Math.min(0.92, value));
}

/** Over/Under lean from how games on this Universal Day have scored against the league average. */
export function totalLean(memory: PatternMemory | null | undefined, ud: number | null): { side: "over" | "under" | "pass"; strong: boolean; detail: string } {
  const stat = ud == null ? undefined : memory?.totals.get(ud);
  const avg = memory?.leagueAvgTotal ?? null;
  if (stat && avg != null && stat.n >= 4) {
    const diff = (stat.avg - avg) / avg;
    const overRate = stat.overs / stat.n;
    if (diff >= 0.06 && overRate >= 0.6) return { side: "over", strong: stat.n >= 8 && overRate >= 0.7, detail: `Universal Day ${ud} games average ${stat.avg.toFixed(1)} points against a ${avg.toFixed(1)} league average (${stat.overs}/${stat.n} above it).` };
    if (diff <= -0.06 && overRate <= 0.4) return { side: "under", strong: stat.n >= 8 && overRate <= 0.3, detail: `Universal Day ${ud} games average ${stat.avg.toFixed(1)} points against a ${avg.toFixed(1)} league average (${stat.n - stat.overs}/${stat.n} at or below it).` };
    return { side: "pass", strong: false, detail: `Universal Day ${ud} games score near the league average (${stat.avg.toFixed(1)} against ${avg.toFixed(1)}).` };
  }
  if (ud === 5) return { side: "over", strong: false, detail: "5 is the volatile, high-scoring day. No scored games on file for this league yet." };
  if (ud === 3 || ud === 22) return { side: "under", strong: false, detail: `${ud} is a low-scoring day in the saved notes. No scored games on file for this league yet.` };
  return { side: "pass", strong: false, detail: "No scoring pattern on file for this day yet." };
}
