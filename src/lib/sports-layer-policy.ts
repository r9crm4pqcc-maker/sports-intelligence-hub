/** Public sports policy; membership readings remain disabled until access is defined. */
export const SPORTS_DAY_MOOD: Record<number, string> = {
  1: "Fast starts; the aggressor", 2: "Cooperation and patience", 3: "Loud, social, scrambling",
  4: "Work and order; grind and flags", 5: "Volatile; swings and turnovers",
  6: "Steady; the home side settles in", 7: "Gamble day; unusual developments",
  8: "Money and karma; what is owed comes back", 9: "Chameleon; mirrors the other side",
  11: "Emotional, high-strung", 22: "Builder; a plan holds", 33: "Influence; one person swings the room",
};
export const SPORTS_HIGHER_TIER_ENABLED = false;
export const OFFICIATING_UNCERTAINTY = "Officiating is an unscored wild card. No player intent or game-fixing is inferred. Energy describes tempo and mood, not a final score or guaranteed outcome.";

export interface OrderedSignal { side: "home" | "away"; weight: number; priority?: number; appliedWeight?: number; weightMultiplier?: number }
/** Cap ALL lower-priority opposition together, so no number of lower signals reverses a lead. */
export function enforceSportsLayerOrder<T extends OrderedSignal>(votes: T[]): void {
  const tiers = [...new Set(votes.map(v => v.priority ?? 99))].sort((a, b) => a - b);
  for (const tier of tiers) {
    const margin = votes.filter(v => (v.priority ?? 99) <= tier).reduce((n, v) => n + (v.side === "home" ? v.weight : -v.weight), 0);
    if (Math.abs(margin) < 1e-9) continue;
    const side = margin > 0 ? "home" : "away";
    const lower = votes.filter(v => (v.priority ?? 99) > tier && v.side !== side && v.weight > 0);
    const opposition = lower.reduce((n, v) => n + v.weight, 0);
    // Retain half of the higher lead even under arbitrary tuned weights.
    const allowed = Math.abs(margin) / 2;
    if (opposition <= allowed) continue;
    for (const vote of lower) {
      const factor = allowed / opposition;
      vote.weight *= factor;
      vote.appliedWeight = vote.weight;
      vote.weightMultiplier = (vote.weightMultiplier ?? 1) * factor;
    }
  }
}
