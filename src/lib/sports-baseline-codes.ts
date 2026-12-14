import codes from "./sports-reported-codes.json";
import { chartKey } from "./sports-compat-chart";
import type { VoteResult } from "./vote-decode";

export interface ReportedCodeMatch { venue?: "home" | "away"; ud?: number; sign?: string; horseYear?: boolean; lp?: number; starterLp?: number; coachLp?: number; lpIsUd?: boolean }
export interface ReportedCode { id: number; tier: number; wins: number; n: number; label: string; match: ReportedCodeMatch }

/**
 * The 144 codes exactly as written in the user's FINAL UPDATE file (2026 NFL, weeks 1–11).
 * User-reported counts: shown beside a game when they apply, never fed into the pick or the simulation.
 * Measured results live in pattern memory, which is rebuilt from stored finished games.
 */
export const REPORTED_CODES = codes as ReportedCode[];

export const REPORTED_TIER_NAMES: Record<number, string> = {
  1: "Complete fades", 2: "Heavy fades", 3: "Negative leans", 4: "Slight disadvantage", 5: "Coin-flip",
  6: "Modest edge", 7: "Solid signals", 8: "High-confidence edges", 9: "Reported locks",
};

/** Color, total and kickoff-window codes from the same file. Display only. */
export const REPORTED_EXTRA_CODES = [
  { label: "Gold on Universal Day 11", wins: 4, n: 4, kind: "Color" },
  { label: "Navy on Universal Day 11", wins: 7, n: 8, kind: "Color" },
  { label: "Orange on Universal Day 9", wins: 6, n: 7, kind: "Color" },
  { label: "Orange on Universal Day 11", wins: 6, n: 8, kind: "Color" },
  { label: "Red on Universal Day 7", wins: 6, n: 8, kind: "Color" },
  { label: "Silver on Universal Day 11", wins: 2, n: 8, kind: "Color" },
  { label: "Yellow on Universal Day 7", wins: 1, n: 5, kind: "Color" },
  { label: "White on Universal Day 11", wins: 1, n: 6, kind: "Color" },
  { label: "White on Universal Day 9", wins: 1, n: 7, kind: "Color" },
  { label: "Universal Day 5 · Over 45", wins: 12, n: 15, kind: "Total" },
  { label: "Universal Day 3 · Under 45", wins: 13, n: 17, kind: "Total" },
  { label: "Universal Day 22 · Under 45", wins: 3, n: 3, kind: "Total" },
  { label: "12 PM kickoff · Away team", wins: 14, n: 22, kind: "Window" },
  { label: "7 PM kickoff · Home team", wins: 9, n: 13, kind: "Window" },
  { label: "6 PM kickoff · Home team", wins: 2, n: 2, kind: "Window" },
];

/** Things the user noticed on one game day, after the games. No record yet, so they carry no percentage. */
export const OBSERVED_DAY_CODES = [
  { date: "2026-12-13", label: "Jersey equals the calendar day", example: "Brock Purdy #13 on the 13th; 49ers won." },
  { date: "2026-12-13", label: "Jersey reduces to the calendar-day root", example: "George Kittle #85 → 13/4 caught a 13-yard touchdown." },
  { date: "2026-12-13", label: "Touchdown distance equals the calendar day or its root", example: "13-yard scores by Kittle, McMillan and Tyson; several 4-yard scores." },
  { date: "2026-12-13", label: "Lucky number equals the calendar day", example: "User note: Colts and Jim Harbaugh lucky 13; both won on the 13th." },
  { date: "2026-12-13", label: "Master 33 player lands the team on 33 points", example: "Baker Mayfield, Buccaneers 33–32." },
  { date: "2026-12-13", label: "Losing streak number equals the Universal Day", example: "Ravens' eighth straight loss on an 8 day." },
];

/** Reported codes that apply to one side of a game. NFL only, since that is where the counts came from. */
export function activeReportedCodes(vote: VoteResult, side: "home" | "away", league: string, neutralSite = false): ReportedCode[] {
  if (league !== "NFL") return [];
  const ud = chartKey(vote.universalDay), lp = chartKey(vote.reads[side].lp), sign = vote.reads[side].sign;
  const person = (roles: string[]) => chartKey(vote.entities.find((e) => e.side === side && roles.includes(e.role) && e.lp)?.lp);
  const starter = person(["quarterback"]), coach = person(["coach", "manager"]);
  return REPORTED_CODES.filter(({ match: m }) => {
    if (m.ud != null && m.ud !== ud) return false;
    if (m.venue && (neutralSite || m.venue !== side)) return false;
    if (m.sign && m.sign !== sign) return false;
    if (m.horseYear && vote.yearSign !== "Horse") return false;
    if (m.lp != null && m.lp !== lp) return false;
    if (m.starterLp != null && m.starterLp !== starter) return false;
    if (m.coachLp != null && m.coachLp !== coach) return false;
    if (m.lpIsUd && (lp == null || lp !== ud)) return false;
    return true;
  });
}
