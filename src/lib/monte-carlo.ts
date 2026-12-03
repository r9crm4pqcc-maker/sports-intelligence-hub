import type { Side, Vote, VoteResult } from "./vote-decode";

export const DEFAULT_MONTE_CARLO_ITERATIONS = 10_000;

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

function hashSeed(votes: Vote[], home: number, away: number): number {
  let h = 2166136261;
  const key = `${home.toFixed(2)}|${away.toFixed(2)}|${votes.length}|${votes[0]?.reason ?? ""}`;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return h || 1337;
}

export function runMonteCarlo(
  result: Pick<VoteResult, "votes" | "home" | "away">,
  options?: { iterations?: number; seed?: number },
): MonteCarloResult {
  const iterations = Math.max(100, Math.min(100_000, Math.round(options?.iterations ?? DEFAULT_MONTE_CARLO_ITERATIONS)));
  const seed = options?.seed ?? hashSeed(result.votes, result.home, result.away);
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
  const baseMean = homeMean - awayMean;
  // Combine per-signal variance with shared game-day/officiating uncertainty.
  const sharedSigma = 0.18 * totalMass;
  const baseSigma = Math.sqrt(signalVar + sharedSigma * sharedSigma);
  const shockSigma = 0.32 * totalMass;

  let homeWins = 0;
  let awayWins = 0;
  let marginSum = 0;
  const margins = new Float64Array(iterations);

  for (let i = 0; i < iterations; i++) {
    let margin = baseMean + baseSigma * nextGaussian(rand);
    // 8% chance of a high-variance game-day swing (turnovers, penalties, late momentum).
    if (rand() < 0.08) margin += shockSigma * nextGaussian(rand);
    margins[i] = margin;
    marginSum += margin;
    if (margin > 0) homeWins++;
    else if (margin < 0) awayWins++;
    else if (rand() < 0.5) homeWins++;
    else awayWins++;
  }

  margins.sort();
  const p05 = margins[Math.floor(iterations * 0.05)] ?? 0;
  const p95 = margins[Math.floor(iterations * 0.95)] ?? 0;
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
    avgMargin: Number((marginSum / iterations).toFixed(2)),
    marginP05: Number(p05.toFixed(2)),
    marginP95: Number(p95.toFixed(2)),
    ci95Pct,
    upsetRate,
    volatility,
  };
}