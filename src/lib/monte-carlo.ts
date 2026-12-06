import type { Side, Vote, VoteResult } from "./vote-decode";

export const DEFAULT_MONTE_CARLO_ITERATIONS = 1_000_000;

export interface MonteCarloStats {
  homeWinRate?: number | null;
  awayWinRate?: number | null;
  neutralSite?: boolean;
  league?: string;
  homeOuts?: number | null;
  awayOuts?: number | null;
  homeImplied?: number | null;
  awayImplied?: number | null;
}

export interface MonteCarloResult {
  iterations: number;
  seed: number;
  homeWins: number;
  awayWins: number;
  homeWinPct: number;
  awayWinPct: number;
  simPick: Side;
  avgMargin: number;
  marginP05: number;
  marginP95: number;
  ci95Pct: number;
  upsetRate: number;
  volatility: "Low" | "Moderate" | "High";
  numerologyEdge: number;
  statsEdge: number;
  statsUsed: string[];
  statsMissing: string[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextGaussian(rand: () => number): number {
  let u = 0;
  let v = 0;
  while (u <= 1e-12) u = rand();
  while (v <= 1e-12) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function hashSeed(votes: Vote[], home: number, away: number, statsEdge: number): number {
  let h = 2166136261;
  const key = `${home.toFixed(2)}|${away.toFixed(2)}|${statsEdge.toFixed(3)}|${votes.length}|${votes[0]?.reason ?? ""}`;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return h || 1337;
}

function computeStatsComponent(stats?: MonteCarloStats): { edge: number; used: string[]; missing: string[]; coverage: number } {
  if (!stats) return { edge: 0, used: [], missing: ["Records", "Home field", "Injuries", "Market price"], coverage: 0 };
  const used: string[] = [];
  const missing: string[] = [];
  let sum = 0;
  let weightSum = 0;

  if (stats.homeWinRate != null && stats.awayWinRate != null) {
    const diff = Math.max(-1, Math.min(1, stats.homeWinRate - stats.awayWinRate));
    sum += diff * 0.5;
    weightSum += 0.5;
    used.push("Records");
  } else {
    missing.push("Records");
  }

  if (stats.neutralSite === false) {
    const homeBonus = stats.league === "NBA" || stats.league === "College Basketball" ? 0.12 : stats.league === "NFL" || stats.league === "College Football" ? 0.09 : 0.07;
    sum += homeBonus * 0.2;
    weightSum += 0.2;
    used.push("Home field");
  } else if (stats.neutralSite === true) {
    used.push("Neutral site");
  } else {
    missing.push("Home field");
  }

  if (stats.homeOuts != null && stats.awayOuts != null) {
    const inj = Math.max(-1, Math.min(1, (stats.awayOuts - stats.homeOuts) / 6));
    sum += inj * 0.15;
    weightSum += 0.15;
    used.push("Injuries");
  } else {
    missing.push("Injuries");
  }

  if (stats.homeImplied != null && stats.awayImplied != null) {
    const mkt = Math.max(-1, Math.min(1, stats.homeImplied - stats.awayImplied));
    sum += mkt * 0.15;
    weightSum += 0.15;
    used.push("Market price");
  } else {
    missing.push("Market price");
  }

  const edge = weightSum > 0 ? Math.max(-1, Math.min(1, sum / weightSum)) : 0;
  return { edge, used, missing, coverage: weightSum };
}

export function runMonteCarlo(
  result: Pick<VoteResult, "votes" | "home" | "away">,
  options?: { iterations?: number; seed?: number; stats?: MonteCarloStats },
): MonteCarloResult {
  const iterations = Math.max(100, Math.min(2_000_000, Math.round(options?.iterations ?? DEFAULT_MONTE_CARLO_ITERATIONS)));
  const statsComp = computeStatsComponent(options?.stats);
  const seed = options?.seed ?? hashSeed(result.votes, result.home, result.away, statsComp.edge);
  const rand = mulberry32(seed);

  let homeMean = 0;
  let awayMean = 0;
  let signalVar = 0;
  for (const vote of result.votes) {
    const w = Math.max(0, vote.appliedWeight ?? vote.weight);
    if (vote.side === "home") homeMean += w;
    else awayMean += w;
    const s = 0.35 * w;
    signalVar += s * s;
  }
  if (homeMean === 0 && awayMean === 0) {
    homeMean = Math.max(0, result.home);
    awayMean = Math.max(0, result.away);
  }

  const totalMass = Math.max(1, homeMean + awayMean);
  const numerologyMean = homeMean - awayMean;
  const numerologyEdge = Number((numerologyMean / totalMass).toFixed(3));
  // Blend real pregame statistics up to 35% of total mass, scaled by available stat coverage.
  const statsMass = totalMass * 0.35 * statsComp.coverage;
  const statsMean = statsComp.edge * statsMass;
  const combinedMass = totalMass + statsMass;
  const baseMean = numerologyMean + statsMean;

  // Combine per-signal variance with shared game-day/officiating uncertainty.
  const sharedSigma = 0.18 * combinedMass;
  const baseSigma = Math.sqrt(signalVar + sharedSigma * sharedSigma);
  const shockSigma = 0.32 * combinedMass;

  let homeWins = 0;
  let awayWins = 0;
  let marginSum = 0;
  let marginSqSum = 0;

  for (let i = 0; i < iterations; i++) {
    let margin = baseMean + baseSigma * nextGaussian(rand);
    // 8% chance of a high-variance game-day swing (turnovers, penalties, late momentum).
    if (rand() < 0.08) margin += shockSigma * nextGaussian(rand);
    marginSum += margin;
    marginSqSum += margin * margin;
    if (margin > 0) homeWins++;
    else if (margin < 0) awayWins++;
    else if (rand() < 0.5) homeWins++;
    else awayWins++;
  }

  const avgMargin = marginSum / iterations;
  const variance = Math.max(0, marginSqSum / iterations - avgMargin * avgMargin);
  const stdDev = Math.sqrt(variance);
  const p05 = avgMargin - 1.645 * stdDev;
  const p95 = avgMargin + 1.645 * stdDev;
  const homeWinPct = Number(((homeWins / iterations) * 100).toFixed(1));
  const awayWinPct = Number(((awayWins / iterations) * 100).toFixed(1));
  const simPick: Side = homeWins >= awayWins ? "home" : "away";
  const p = Math.max(homeWins, awayWins) / iterations;
  const ci95Pct = Number((1.96 * Math.sqrt((p * (1 - p)) / iterations) * 100).toFixed(2));
  const upsetRate = Number((Math.min(homeWinPct, awayWinPct)).toFixed(1));
  const volatility = upsetRate >= 38 ? "High" : upsetRate >= 22 ? "Moderate" : "Low";

  return {
    iterations,
    seed,
    homeWins,
    awayWins,
    homeWinPct,
    awayWinPct,
    simPick,
    avgMargin: Number(avgMargin.toFixed(2)),
    marginP05: Number(p05.toFixed(2)),
    marginP95: Number(p95.toFixed(2)),
    ci95Pct,
    upsetRate,
    volatility,
    numerologyEdge,
    statsEdge: Number(statsComp.edge.toFixed(3)),
    statsUsed: statsComp.used,
    statsMissing: statsComp.missing,
  };
}