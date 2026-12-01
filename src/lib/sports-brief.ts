// Explicit readout of the 7-step engine plus the 8 checks the card was asked to show.
import { monthName, type DateMatrix } from "./full-decode";
import { numberFit } from "./path28";
import { recordVibrations, type RecordStats } from "./sports-record-vibrations";
import {
  SPECIAL_NUMBERS,
  fmt,
  signRelation,
  numberRelation,
  chineseMonthSign,
  type Num,
  type Sign,
  type VoteResult,
} from "./vote-decode";

export type Tone = "friend" | "enemy" | "neutral" | "master" | "info";
export interface BriefLine { tone: Tone; text: string }
export interface BriefSection { n: number; title: string; lines: BriefLine[] }
export interface DoingRow { label: string; edge: string; reason: string }
export interface BriefEntity {
  recordStats?: RecordStats;
  py?: Num; pm?: Num; pw?: Num; ph?: readonly number[];
  side: "home" | "away" | "venue";
  kind: "team" | "player" | "city" | "stadium";
  name: string;
  role?: string;
  jersey?: string;
  date?: readonly [number, number, number];
  yearSign?: Sign;
  lp?: Num;
  pd?: Num;
  lucky?: number;
  matrix?: DateMatrix;
}
export interface MatchBrief { doing: DoingRow[]; sections: BriefSection[]; upgrades: BriefSection[] }

/** Sports summaries mirror only production votes and retained facts. */
export function buildMatchBrief(v: VoteResult, entities: BriefEntity[], names: { home: string; away: string; month: number }): MatchBrief {
  const lines = (layer: string): BriefLine[] => v.votes.filter(x=>x.layer===layer).map(x=>({ tone: "info", text: `${names[x.side]}: ${x.reason}` }));
  const chart: BriefLine[] = entities.filter(e=>e.lp).map(e=>({ tone: "info", text: `${e.name} Life Path ${e.lp ? fmt(e.lp) : "unknown"}` }));
  chart.push({ tone: "info", text: "Team Life Path against Universal Day leads; secondary day, Personal Year and Personal Month follow." });
  return {
    doing: v.steps.map(s=>({ label:s.label, edge:s.edge ? names[s.edge] : "Even", reason:s.reason })),
    sections: [
      { n:1, title:"Number compatibility chart", lines:[...chart,...lines("Number pairs")] },
      { n:2, title:"Stacking breakdown", lines:lines("Game-day energy") },
      { n:3, title:"Chinese animal friend / enemy", lines:[...v.notes.filter(n=>n.includes(" against ")).map(text=>({tone:"info" as const,text})), ...lines("Chinese zodiac")] },
      { n:4, title:"Jersey number resonance", lines:lines("Stars & venue") },
      { n:5, title:"Venue and city for each side", lines:lines("Team core") },
    ],
    upgrades:[{n:6,title:"Colorology",lines:lines("Colors")}, {n:7,title:"Officiating",lines:v.decision.cautions.map(text=>({tone:"info",text}))}],
  };
}
