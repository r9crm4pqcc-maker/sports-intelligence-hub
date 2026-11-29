// Family-weighted scoring core (separate mode; does not replace Learned Code).
// Weights come from the user's notes: Life Path pair 30%, enemy year and Chinese pairs 25%,
// day fit 20%, home and venue 10%, internal pairs 10%, records and Personal Day 5%.
// Each family is scored on its own, so a family with many small signals counts once.
import type { Vote } from "./vote-decode";

export const FAMILY_WEIGHTS = {
  lifePathPair: 0.30,
  enemyYearChinese: 0.25,
  dayFit: 0.20,
  homeVenue: 0.10,
  internalPairs: 0.10,
  recordsPersonalDay: 0.05,
} as const;
export type Family = keyof typeof FAMILY_WEIGHTS;

/** Maps a vote to one family. Personal Day signals go to records/personal day, not day fit. */
export function familyOf(vote: Pick<Vote, "layer" | "signalId" | "reason">): Family | null {
  const id = (vote.signalId ?? "").toLowerCase();
  const reason = (vote.reason ?? "").toLowerCase();
  // Home-field advantage is a home/venue signal, even when it sits under the Records layer.
  if (id.includes("home-field") || reason.includes("home field") || reason.includes("home/road")) return "homeVenue";
  if (vote.layer === "Records" || id.includes("personal-day") || reason.includes("personal ")) return "recordsPersonalDay";
  if (vote.layer === "Stars & venue") return "homeVenue";
  if (vote.layer === "Chinese zodiac") return "enemyYearChinese";
  if (vote.layer === "Number pairs") return "lifePathPair";
  if (vote.layer === "Team core") return "internalPairs";
  if (vote.layer === "Game-day energy") return "dayFit";
  return null; // Colors and anything unmapped stay out of the core
}

/**
 * Score per family in [-1, 1]: home total minus away total, divided by the family's total magnitude.
 * Positive favors home. Families with no votes score 0.
 */
export function scoreFamilies(votes: Vote[]): Record<Family, number> {
  const acc: Record<Family, { home: number; away: number }> = {
    lifePathPair: { home: 0, away: 0 }, enemyYearChinese: { home: 0, away: 0 }, dayFit: { home: 0, away: 0 },
    homeVenue: { home: 0, away: 0 }, internalPairs: { home: 0, away: 0 }, recordsPersonalDay: { home: 0, away: 0 },
  };
  for (const v of votes) {
    const f = familyOf(v);
    if (!f) continue;
    const w = Math.abs(v.weight ?? 0);
    if (w === 0) continue;
    acc[f][v.side === "home" ? "home" : "away"] += w;
  }
  const out = {} as Record<Family, number>;
  for (const f of Object.keys(FAMILY_WEIGHTS) as Family[]) {
    const { home, away } = acc[f];
    const total = home + away;
    out[f] = total > 0 ? (home - away) / total : 0;
  }
  return out;
}

/** Combined score: sum of family score times family weight. Positive favors home. */
export function familyCoreScore(votes: Vote[]): number {
  const s = scoreFamilies(votes);
  return (Object.keys(FAMILY_WEIGHTS) as Family[]).reduce((sum, f) => sum + s[f] * FAMILY_WEIGHTS[f], 0);
}

/** Pick from the core. Returns null on an exact tie so the caller can fall back to the existing pick. */
export function familyCorePick(votes: Vote[]): "home" | "away" | null {
  const score = familyCoreScore(votes);
  if (score > 0) return "home";
  if (score < 0) return "away";
  return null;
}
