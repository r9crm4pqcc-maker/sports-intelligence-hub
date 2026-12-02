/** Sports reading policy: all retained readings are free and unlocked. */
export const SPORTS_DAY_MOOD: Record<number, string> = {
  1: "Fast starts; the aggressor", 2: "Cooperation and patience", 3: "Loud, social, scrambling",
  4: "Work and order; grind and flags", 5: "Volatile; swings and turnovers",
  6: "Steady; the home side settles in", 7: "Gamble day; unusual developments",
  8: "Money and karma; what is owed comes back", 9: "Chameleon; mirrors the other side",
  11: "Emotional, high-strung", 22: "Builder; a plan holds", 33: "Influence; one person swings the room",
};
export const SPORTS_SPECIAL_DATES_ENABLED = true;
export const OFFICIATING_UNCERTAINTY = "Officiating is an unscored wild card. No player intent or game-fixing is inferred. Energy describes tempo and mood, not a final score or guaranteed outcome.";

export interface OrderedSignal { side: "home" | "away"; weight: number; priority?: number; signalId?: string; appliedWeight?: number; weightMultiplier?: number }

/** Hierarchy-bounded weights: Numbers > Chinese (Enemy Year heaviest) > Founding/City > Seasoning. */
export const SPORTS_LAYER_WEIGHTS: Record<string, number> = {
  "Game-day energy/kept-universal-day-six": 8,
  "Number pairs/kept-team-lifepath-universal-day": 6,
  "Number pairs/kept-secondary-day": 4,
  "Number pairs/kept-personal-year": 4,
  "Number pairs/kept-personal-month": 4,
  "Number pairs/kept-soulmate-date": 3,
  "Number pairs/kept-beneficial-date": 3,
  "Number pairs/kept-fatal-date": 3,
  "Number pairs/kept-challenging-date": 2.5,
  "Chinese zodiac/kept-enemy-year": 4,
  "Chinese zodiac/kept-opponent-trine": 2,
  "Chinese zodiac/kept-opponent-clash": 2,
  "Chinese zodiac/kept-year-trine": 1.5,
  "Chinese zodiac/kept-month-trine": 1.5,
  "Chinese zodiac/kept-month-clash": 1.5,
  "Number pairs/kept-lifepath-opponent": 1,
  "Number pairs/kept-lifepath-team": 1,
  "Team core/kept-city-lifepath": 1,
  "Colors/kept-color-support": 0.25,
  "Stars & venue/kept-first-letter": 0.25,
  "Stars & venue/kept-first-vowel": 0.25,
  "Stars & venue/kept-lucky": 0.25,
  "Stars & venue/kept-jersey": 0.25,
};

const PRIORITY_FALLBACK_WEIGHT: Record<number, number> = { 0: 6, 1: 4, 2: 4, 3: 3, 4: 4, 5: 2, 6: 1.5, 7: 1, 8: 0.25 };

export function sportsSignalWeight(signalId?: string, priority = 8): number {
  if (signalId && signalId in SPORTS_LAYER_WEIGHTS) return SPORTS_LAYER_WEIGHTS[signalId];
  return PRIORITY_FALLBACK_WEIGHT[priority] ?? 0.25;
}

/** Hierarchy-ordered weighted resolver: combines signals with strict layer weights and never passes. */
export function resolveSportsOrder(votes: OrderedSignal[]): { side: "home" | "away" | null; priority: number | null; conflict: boolean; homeTotal: number; awayTotal: number } {
  let homeTotal = 0, awayTotal = 0;
  for (const v of votes) {
    const w = v.weight > 0 ? v.weight : sportsSignalWeight(v.signalId, v.priority ?? 8);
    if (v.side === "home") homeTotal += w;
    else awayTotal += w;
  }
  const tiers = [...new Set(votes.map(v => v.priority ?? 8))].sort((a, b) => a - b);
  let decidingPriority: number | null = null;
  for (const priority of tiers) {
    let h = 0, a = 0;
    for (const v of votes) {
      if ((v.priority ?? 8) !== priority) continue;
      const w = v.weight > 0 ? v.weight : sportsSignalWeight(v.signalId, priority);
      if (v.side === "home") h += w;
      else a += w;
    }
    if (Math.abs(h - a) > 1e-9) { decidingPriority = priority; break; }
  }
  if (Math.abs(homeTotal - awayTotal) > 1e-9) {
    return { side: homeTotal > awayTotal ? "home" : "away", priority: decidingPriority, conflict: false, homeTotal, awayTotal };
  }
  if (decidingPriority !== null) {
    let h = 0, a = 0;
    for (const v of votes) {
      if ((v.priority ?? 8) !== decidingPriority) continue;
      const w = v.weight > 0 ? v.weight : sportsSignalWeight(v.signalId, decidingPriority);
      if (v.side === "home") h += w;
      else a += w;
    }
    return { side: h >= a ? "home" : "away", priority: decidingPriority, conflict: false, homeTotal, awayTotal };
  }
  return { side: votes.length > 0 ? "home" : null, priority: null, conflict: false, homeTotal, awayTotal };
}

/** Applies hierarchy-bounded weights to every signal. */
export function enforceSportsLayerOrder<T extends OrderedSignal>(votes: T[]): void {
  for (const vote of votes) {
    vote.weight = sportsSignalWeight(vote.signalId, vote.priority ?? 8);
    vote.appliedWeight = vote.weight;
    delete vote.weightMultiplier;
  }
}
