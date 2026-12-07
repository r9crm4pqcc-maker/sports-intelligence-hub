import type { Side, Vote, VoteResult } from "./vote-decode";

export const DEFAULT_MONTE_CARLO_ITERATIONS = 1_000_000;

export interface MonteCarloStats {
  homeWinRate?: number | null;
  awayWinRate?: number | null;
  neutralSite?: boolean;
  league?: string;
  homeOuts?: number | null;
  awayOuts?: number | null;
  homeLast10?: number | null;
  awayLast10?: number | null;
  homeSplit?: number | null;
  awaySplit?: number | null;
  homeRestDays?: number | null;
  awayRestDays?: number | null;
  homeH2H?: number | null;
  homeInjuryImpact?: number | null;
  awayInjuryImpact?: number | null;
  homeScoringMean?: number | null;
  awayScoringMean?: number | null;
  homeScoringSd?: number | null;
  awayScoringSd?: number | null;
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
  pureHomeWins: number;
  pureAwayWins: number;
  pureHomeWinPct: number;
  pureAwayWinPct: number;
  conflictPct: number;
  highConflict: boolean;
  factorImpacts: { label: string; weight: number; homePctChange: number }[];
  scores: null | { home: [number, number]; away: [number, number]; homeMean: number; awayMean: number; marginMean: number; totalMean: number };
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

export const HIGH_CONFLICT_THRESHOLD_PCT = 12;

function validRate(value?: number | null): value is number {
  return value != null && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function computeStatsComponent(stats?: MonteCarloStats) {
  const used: string[] = [], missing: string[] = [];
  const factors: { label: string; weight: number; edge: number }[] = [];
  const bounded = (value: number) => Math.max(-1, Math.min(1, value));
  const pair = (label: string, weight: number, home?: number | null, away?: number | null) => {
    if (validRate(home) && validRate(away)) factors.push({ label, weight, edge: home - away });
    else missing.push(label);
  };
  pair("Records", 0.24, stats?.homeWinRate, stats?.awayWinRate);
  pair("Last 10", 0.20, stats?.homeLast10, stats?.awayLast10);
  pair("Home/Away splits", 0.16, stats?.homeSplit, stats?.awaySplit);
  if (stats?.homeRestDays != null && stats?.awayRestDays != null && Number.isFinite(stats.homeRestDays) && Number.isFinite(stats.awayRestDays) && stats.homeRestDays >= 0 && stats.awayRestDays >= 0)
    factors.push({ label: "Rest", weight: 0.10, edge: bounded((stats.homeRestDays - stats.awayRestDays) / 7) });
  else missing.push("Rest");
  if (validRate(stats?.homeH2H)) factors.push({ label: "Head-to-head", weight: 0.08, edge: stats.homeH2H * 2 - 1 });
  else missing.push("Head-to-head");
  const homeInjury = stats?.homeInjuryImpact ?? (stats?.homeOuts != null ? stats.homeOuts * 0.25 : null);
  const awayInjury = stats?.awayInjuryImpact ?? (stats?.awayOuts != null ? stats.awayOuts * 0.25 : null);
  if (homeInjury != null && awayInjury != null && Number.isFinite(homeInjury) && Number.isFinite(awayInjury) && homeInjury >= 0 && awayInjury >= 0)
    factors.push({ label: "Injuries", weight: 0.08, edge: bounded((awayInjury - homeInjury) / 6) });
  else missing.push("Injuries");
  if (stats?.neutralSite === false) factors.push({ label: "Home field", weight: 0.06, edge: /basketball|NBA/.test(stats.league ?? "") ? 0.12 : 0.09 });
  else if (stats?.neutralSite === true) factors.push({ label: "Neutral site", weight: 0.06, edge: 0 });
  else missing.push("Home field");
  if (validRate(stats?.homeImplied) && validRate(stats?.awayImplied) && stats.homeImplied + stats.awayImplied > 0) {
    const sum = stats.homeImplied + stats.awayImplied;
    factors.push({ label: "Market price", weight: 0.08, edge: (stats.homeImplied - stats.awayImplied) / sum });
  } else missing.push("Market price");
  used.push(...factors.map(f => f.label));
  const coverage = factors.reduce((sum, f) => sum + f.weight, 0);
  const weightedEdge = factors.reduce((sum, f) => sum + f.edge * f.weight, 0);
  return { edge: coverage ? weightedEdge / coverage : 0, weightedEdge, used, missing, coverage, factors };
}

// Normal CDF for model-based factor attribution; not an observed win-rate estimate.
function normalCdf(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const p = 1 - Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * poly;
  return z >= 0 ? p : 1 - p;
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
  for (const vote of result.votes.filter(v => !/records|stats|market/i.test(v.layer))) {
    const w = Math.max(0, vote.appliedWeight ?? vote.weight);
    if (vote.side === "home") homeMean += w;
    else awayMean += w;
    const s = 0.35 * w;
    signalVar += s * s;
  }
  if (result.votes.length === 0 && homeMean === 0 && awayMean === 0) {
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

  const pureSigma = Math.sqrt(signalVar + (0.18 * totalMass) ** 2);
  const pureShock = 0.32 * totalMass;
  const impactProbability = (mean: number) => 0.92 * normalCdf(mean / baseSigma) + 0.08 * normalCdf(mean / Math.hypot(baseSigma, shockSigma));
  const factorImpacts = statsComp.factors.map(f => ({ label: f.label, weight: f.weight,
    homePctChange: Number(((impactProbability(baseMean) - impactProbability(baseMean - f.edge * f.weight * totalMass * 0.35)) * 100).toFixed(2)) }));
  const st = options?.stats;
  const hasScores = st?.homeScoringMean != null && st.awayScoringMean != null && st.homeScoringSd != null && st.awayScoringSd != null
    && [st.homeScoringMean, st.awayScoringMean, st.homeScoringSd, st.awayScoringSd].every(v => Number.isFinite(v) && v >= 0);
  const scoreScale = hasScores ? Math.max(1, Math.hypot(st?.homeScoringSd ?? 0, st?.awayScoringSd ?? 0)) : 0;
  const homeHistogram = new Map<number, number>(), awayHistogram = new Map<number, number>();
  let homeScoreSum = 0, awayScoreSum = 0;
  let pureHomeWins = 0;
  let homeWins = 0;
  let awayWins = 0;
  let marginSum = 0;
  let marginSqSum = 0;

  for (let i = 0; i < iterations; i++) {
    const noise = nextGaussian(rand);
    const shock = rand() < 0.08 ? nextGaussian(rand) : 0;
    const pureMargin = numerologyMean + pureSigma * noise + pureShock * shock;
    if (pureMargin > 0 || (pureMargin === 0 && rand() < 0.5)) pureHomeWins++;
    const margin = baseMean + baseSigma * noise + shockSigma * shock;
    if (hasScores) {
      const projectedMargin = margin / Math.max(1, combinedMass) * scoreScale;
      const total = Math.max(0, (st?.homeScoringMean ?? 0) + (st?.awayScoringMean ?? 0) + scoreScale * nextGaussian(rand));
      const homeScore = Math.max(0, Math.round((total + projectedMargin) / 2));
      const awayScore = Math.max(0, Math.round((total - projectedMargin) / 2));
      homeScoreSum += homeScore; awayScoreSum += awayScore;
      homeHistogram.set(homeScore, (homeHistogram.get(homeScore) ?? 0) + 1);
      awayHistogram.set(awayScore, (awayHistogram.get(awayScore) ?? 0) + 1);
    }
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

  const percentile = (hist: Map<number, number>, p: number) => {
    let count = 0;
    for (const [value, n] of [...hist.entries()].sort((a, b) => a[0] - b[0])) { count += n; if (count >= iterations * p) return value; }
    return 0;
  };
  const pureHomeWinPct = Number((pureHomeWins / iterations * 100).toFixed(1));
  const pureAwayWinPct = Number((100 - pureHomeWinPct).toFixed(1));
  const conflictPct = Number((Math.abs(pureHomeWins - homeWins) / iterations * 100).toFixed(1));
  return {
    pureHomeWins, pureAwayWins: iterations - pureHomeWins, pureHomeWinPct, pureAwayWinPct,
    conflictPct, highConflict: Math.abs(pureHomeWins - homeWins) / iterations * 100 > HIGH_CONFLICT_THRESHOLD_PCT,
    factorImpacts,
    scores: hasScores ? { home: [percentile(homeHistogram, 0.05), percentile(homeHistogram, 0.95)],
      away: [percentile(awayHistogram, 0.05), percentile(awayHistogram, 0.95)],
      homeMean: homeScoreSum / iterations, awayMean: awayScoreSum / iterations,
      marginMean: (homeScoreSum - awayScoreSum) / iterations, totalMean: (homeScoreSum + awayScoreSum) / iterations } : null,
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