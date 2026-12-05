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

export interface OrderedSignal { side: "home" | "away"; weight: number; priority?: number; appliedWeight?: number; weightMultiplier?: number }
/** First clean layer decides. A split layer is skipped so signs and colors can still speak. */
export function resolveSportsOrder(votes: OrderedSignal[]): { side: "home" | "away" | null; priority: number | null; conflict: boolean } {
  const tiers = [...new Set(votes.map(v => v.priority ?? 99))].filter(tier => tier <= 8).sort((a, b) => a - b);
  let sawSplit = false;
  for (const priority of tiers) {
    const signals = votes.filter(v => v.priority === priority);
    const home = signals.some(v => v.side === "home"), away = signals.some(v => v.side === "away");
    if (home && away) { sawSplit = true; continue; }
    if (home || away) return { side: home ? "home" : "away", priority, conflict: false };
  }
  return { side: null, priority: null, conflict: sawSplit };
}
/** Compatibility for legacy consumers: a binary decisive marker, never weighted scoring. */
export function enforceSportsLayerOrder<T extends OrderedSignal>(votes: T[]): void {
  const read = resolveSportsOrder(votes);
  let marked = false;
  for (const vote of votes) {
    vote.weight = !marked && vote.priority === read.priority && vote.side === read.side ? 1 : 0;
    if (vote.weight === 1) marked = true;
    vote.appliedWeight = vote.weight;
    delete vote.weightMultiplier;
  }
}
