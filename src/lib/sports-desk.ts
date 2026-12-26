import { activeReportedCodes } from "./sports-baseline-codes";
import { soccerMirrorWarning, type PositionInjury } from "./sports-final-rules";
import type { ESPNGame, OddsBlock } from "./espn";
import { runCascade, simulateCascade, type CascadeResult, type CascadeSim } from "./sports-cascade";
import { totalLean, type LedgerRow, type PatternMemory } from "./sports-patterns";
import { compatStrength, decodeDate, westernSign } from "./sports-decode";
import { learnedNumberRelation, type EntityProfile, type VoteResult } from "./vote-decode";
import { venueLocalHour } from "./sports-cycles";
import ratings from "./team-ratings.json";
import { readDeskStorage, writeDeskStorage } from "./desk-storage";

export const SPORTS_FACTORS = [
  { key: "form", label: "Recent record" },
  { key: "home", label: "Home court" },
  { key: "injuries", label: "Injury report" },
  { key: "market", label: "Market price" },
] as const;
export const SYMBOL_FACTORS = [
  { key: "gameday", label: "Game-date numbers" },
  { key: "identity", label: "Founding & team identity" },
  { key: "numbers", label: "Name & city numbers" },
  { key: "zodiac", label: "Zodiac" },
  { key: "venue", label: "Venue & timing" },
  { key: "colors", label: "Colors" },
] as const;
export type SportsKey = (typeof SPORTS_FACTORS)[number]["key"];
export type SymbolKey = (typeof SYMBOL_FACTORS)[number]["key"];
export type Grade = "Pass" | "Lean" | "Play" | "Strong";
export type MarketName = "moneyline" | "spread" | "total";

export type Weights = {
  sportsMix: number;
  sports: Record<SportsKey, number>;
  symbol: Record<SymbolKey, number>;
};

export const DEFAULT_WEIGHTS: Weights = {
  sportsMix: 100,
  sports: { form: 100, home: 0, injuries: 0, market: 0 },
  symbol: { gameday: 0, identity: 0, numbers: 0, zodiac: 0, venue: 0, colors: 0 },
};

export type FactorRead = {
  key: string;
  family: "sports" | "symbolic";
  label: string;
  edge: number | null;
  detail: string;
  status: "confirmed" | "unconfirmed" | "missing" | "pattern";
};

export type MarketCall = {
  market: MarketName;
  selection: string;
  side: "home" | "away" | "over" | "under" | "pass";
  grade: Grade;
  range: string;
  supports: string[];
  risks: string[];
  featured?: boolean;
};

export type DeskRead = {
  edge: number;
  pick: "home" | "away" | "pass";
  pickName: string;
  factors: FactorRead[];
  markets: MarketCall[];
  missing: string[];
  lean?: string | null;
  avoid?: boolean;
  /** The ordered tier read behind the pick. */
  cascade?: {
    decider: string;
    deciderLabel: string;
    steps: { tier: string; label: string; side: "home" | "away" | null; detail: string }[];
    hits: string[];
    /** User-reported codes that apply to each side. Shown only; never part of the pick. */
    reported?: { home: string[]; away: string[] };
    against: number;
    agree: number;
    codes: { home: string[]; away: string[] };
    ud: number | null;
  };
  /** Exactly 1,000,000 runs of the same tier read; the winner always matches the pick. */
  sim?: { iterations: number; homeWinPct: number; awayWinPct: number; confidence: number };
};

export type WeightVersion = { id: string; createdAt: string; weights: Weights };
export type GradeMark = "hit" | "miss" | "push" | "na";
export type FrozenCall = { read: DeskRead; weights: Weights };
export type DeskSnapshot = {
  id: string;
  league: string;
  gameId: string;
  date: string;
  home: string;
  away: string;
  venue: string;
  startTime: string;
  odds: OddsBlock;
  fingerprint: string;
  capturedAt: string;
  engine: number;
  baselineVersion: string;
  candidateVersion: string;
  baseline: FrozenCall;
  candidate: FrozenCall;
  updatedBecause: string | null;
  note: string;
  saved: boolean;
  result: null | {
    homeScore: number;
    awayScore: number;
    gradedAt: string;
    markets: { market: MarketName; baseline: GradeMark; candidate: GradeMark }[];
  };
};
export type DeskState = {
  favorites: string[];
  baseline: WeightVersion;
  candidate: WeightVersion;
  promotions: { at: string; from: string; to: string }[];
  calls: DeskSnapshot[];
  /** Finished games logged as codes for the pattern memory. */
  ledger?: LedgerRow[];
};

const ENGINE = 41;

const NFL_WEIGHTS = {
  teamRating: 4,
  gap50: 3.544,
  gap40: 3.154,
  lifePathCore: 3,
  gap30: 2.593,
  master: 2.5,
  recordMargin: 2.403,
  gap15: 1.441,
  worstDay: 0, // caution only — does not flip a side
  homeField: 0.879,
  personalDayFriend: 0.175,
  birthdateFit: 0,
};

export function emptyDesk(): DeskState {
  const now = new Date().toISOString();
  return {
    favorites: [],
    baseline: { id: "baseline-record-gap", createdAt: now, weights: DEFAULT_WEIGHTS },
    candidate: { id: "candidate-record-gap", createdAt: now, weights: DEFAULT_WEIGHTS },
    promotions: [],
    calls: [],
  };
}

export async function loadDesk(): Promise<DeskState> {
  if (typeof window === "undefined") return emptyDesk();
  try {
    const raw = await readDeskStorage();
    if (!raw) return emptyDesk();
    const parsed = JSON.parse(raw) as DeskState;
    if (!parsed?.baseline?.weights || !parsed?.candidate?.weights || !Array.isArray(parsed.calls)) return emptyDesk();
    if (parsed.baseline.id !== "baseline-record-gap" || !sameWeights(parsed.baseline.weights, DEFAULT_WEIGHTS) || !sameWeights(parsed.candidate.weights, DEFAULT_WEIGHTS)) {
      const now = new Date().toISOString();
      parsed.baseline = { id: "baseline-record-gap", createdAt: now, weights: DEFAULT_WEIGHTS };
      parsed.candidate = { id: "candidate-record-gap", createdAt: now, weights: DEFAULT_WEIGHTS };
    }
    return parsed;
  } catch {
    return emptyDesk();
  }
}

export async function saveDesk(state: DeskState): Promise<boolean> {
  try {
    return await writeDeskStorage(JSON.stringify(state));
  } catch {
    return false;
  }
}

export function sameWeights(a: Weights, b: Weights) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function num(value?: string | number | null) {
  if (value == null || value === "") return null;
  const n = Number(String(value).replace(/[^\d.+-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function implied(american?: string | number | null) {
  const n = num(american);
  if (n == null || n === 0) return null;
  return n > 0 ? 100 / (n + 100) : -n / (-n + 100);
}

function numberRel(a?: { compound: number; reduced: number }, b?: { compound: number; reduced: number }) {
  if (!a || !b) return null;
  const key = (n: { compound: number; reduced: number }) => n.compound === 28 ? 28 : n.reduced;
  const rel = learnedNumberRelation(key(a), key(b));
  if (rel === "friend" || rel === "soulmate" || rel === "same") return "friend" as const;
  if (rel === "enemy" || rel === "worst") return "enemy" as const;
  return "neutral" as const;
}

function dimensionSide(home: ReturnType<typeof numberRel>, away: ReturnType<typeof numberRel>) {
  const score = (rel: ReturnType<typeof numberRel>) => rel === "friend" ? 1 : 0;
  const homeScore = score(home), awayScore = score(away);
  if (homeScore === awayScore) return null;
  return homeScore > awayScore ? "home" as const : "away" as const;
}

function stackSide(vote: VoteResult | null) {
  if (!vote) return null;
  const dims = [
    dimensionSide(numberRel(vote.reads.home.lp, vote.universalDay), numberRel(vote.reads.away.lp, vote.universalDay)),
    dimensionSide(numberRel(vote.reads.home.foundedDay, vote.dayOfMonth), numberRel(vote.reads.away.foundedDay, vote.dayOfMonth)),
    dimensionSide(numberRel(vote.reads.home.lp, vote.reads.away.lp), numberRel(vote.reads.away.lp, vote.reads.home.lp)),
  ];
  const homeCount = dims.filter((side) => side === "home").length;
  const awayCount = dims.filter((side) => side === "away").length;
  if (homeCount >= 2) return "home" as const;
  if (awayCount >= 2) return "away" as const;
  return null;
}

function winRate(record?: string) {
  const match = record?.match(/(\d+)\s*-\s*(\d+)/);
  if (!match) return null;
  const wins = Number(match[1]);
  const games = wins + Number(match[2]);
  return games ? wins / games : null;
}

function clamp(n: number) {
  return Math.max(-1, Math.min(1, n));
}

const LAYER: Record<string, SymbolKey> = {
  "Game-day energy": "gameday",
  "Team core": "identity",
  "Number pairs": "numbers",
  "Chinese zodiac": "zodiac",
  "Stars & venue": "venue",
  Colors: "colors",
  Records: "identity",
};

function symbolicEdges(vote: VoteResult | null) {
  const buckets = new Map<SymbolKey, { home: number; away: number }>();
  for (const row of vote?.votes ?? []) {
    const key = LAYER[row.layer];
    if (!key) continue;
    const bucket = buckets.get(key) ?? { home: 0, away: 0 };
    const weight = Math.abs(row.appliedWeight ?? row.weight ?? 1);
    if (row.side === "home") bucket.home += weight;
    else bucket.away += weight;
    buckets.set(key, bucket);
  }
  return buckets;
}

function homeCourt(game: ESPNGame) {
  if (game.neutralSite) return null;
  if (game.league === "NBA" || game.league === "College Basketball") return 0.12;
  if (game.league === "NFL" || game.league === "College Football") return 0.09;
  if (game.league === "NHL" || game.league === "MLB") return 0.07;
  return 0.06;
}

function spreadLine(game: ESPNGame, side: "home" | "away") {
  const home = num(game.odds.spreadHome);
  const away = num(game.odds.spreadAway);
  if (home != null && away != null && home !== 0 && away !== 0 && Math.sign(home) !== Math.sign(away)) return side === "home" ? home : away;
  const raw = `${game.odds.spreadHome || ""} ${game.odds.spreadAway || ""}`.trim();
  const mag = num(game.odds.spreadHome) ?? num(game.odds.spreadAway);
  if (mag == null) return null;
  const text = raw.toUpperCase();
  const homeNamed = Boolean(game.homeAbbr && text.includes(game.homeAbbr.toUpperCase()));
  const awayNamed = Boolean(game.awayAbbr && text.includes(game.awayAbbr.toUpperCase()));
  const favorite = homeNamed && !awayNamed ? (mag < 0 ? "home" : "away") : awayNamed && !homeNamed ? (mag < 0 ? "away" : "home") : null;
  if (!favorite) return side === "home" ? mag : away != null ? away : -mag;
  const favoriteLine = mag < 0 ? mag : -Math.abs(mag);
  return side === favorite ? favoriteLine : -favoriteLine;
}

function fmtSpread(line: number) {
  const text = Number.isInteger(line) ? String(line) : String(line);
  return line > 0 ? `+${text}` : text;
}

function showNum(n?: { compound: number; reduced: number }) {
  if (!n || !Number.isFinite(n.reduced)) return "";
  return n.compound === n.reduced ? String(n.reduced) : `${n.compound}/${n.reduced}`;
}

function datedEntities(vote: VoteResult, role: string, side?: EntityProfile["side"]) {
  return vote.entities.filter((entity) => entity.role === role && entity.date && entity.lp && (side == null || entity.side === side));
}

function dateStack(entity: EntityProfile) {
  const [month, day] = (entity.date ?? "").split("/").map(Number);
  const sun = month && day ? westernSign(month, day).sign : "";
  return [
    `${entity.name} ${entity.date}`,
    `life path ${showNum(entity.lp)}`,
    `day ${showNum(entity.secondary)}`,
    `personal year ${showNum(entity.py)}`,
    `personal month ${showNum(entity.pm)}`,
    `personal day ${showNum(entity.pd)}`,
    entity.ph ? `personal hour ${entity.ph.map(showNum).join(" → ")}` : "",
    sun,
    entity.yearSign ? `${entity.yearSign} year` : "",
    entity.monthSign ? `${entity.monthSign} month` : "",
    entity.lucky != null ? `lucky ${entity.lucky}` : "",
  ].filter(Boolean).join(". ") + ".";
}

function symbolDetail(key: SymbolKey, vote: VoteResult | null, game: ESPNGame) {
  if (!vote?.calendar) return null;
  if (key === "gameday") {
    const date = decodeDate(vote.calendar.year, vote.calendar.month, vote.calendar.day, vote.calendar.hour);
    return `Game date ${vote.calendar.month}/${vote.calendar.day}/${vote.calendar.year}. Universal day ${date.universalDay}. Universal month ${date.universalMonth}. Universal year ${date.universalYear}. ${date.westernSign}. Moon ${date.moonSign}, ${date.moonPhase}. Chinese ${date.chineseYear} year, ${date.chineseMonth} month${date.chineseHour ? `, ${date.chineseHour} hour` : ""}.`;
  }
  if (key === "identity") {
    const teams = [...datedEntities(vote, "Team", "away"), ...datedEntities(vote, "Team", "home")];
    return teams.length ? teams.map(dateStack).join(" ") : null;
  }
  if (key === "numbers") {
    const home = showNum(vote.reads.home.name);
    const away = showNum(vote.reads.away.name);
    const city = datedEntities(vote, "City")[0];
    return `First letter ${game.awayTeam} ${away}. First letter ${game.homeTeam} ${home}.${city ? ` ${dateStack(city)}` : ""}`;
  }
  if (key === "zodiac") {
    const away = datedEntities(vote, "Team", "away")[0];
    const home = datedEntities(vote, "Team", "home")[0];
    if (!away?.yearSign || !home?.yearSign) return null;
    return `${game.awayTeam} ${away.yearSign} / ${away.monthSign}. ${game.homeTeam} ${home.yearSign} / ${home.monthSign}. Game year ${vote.yearSign}. Game month ${vote.monthSign}.`;
  }
  if (key === "venue") {
    const places = [...datedEntities(vote, "City"), ...datedEntities(vote, "Stadium")];
    return places.length ? places.map(dateStack).join(" ") : null;
  }
  const colors = vote.votes.filter((row) => row.layer === "Colors").map((row) => row.reason);
  return colors.length ? colors.join(". ") : "Colors checked against the game-day numbers. None support a side.";
}

function nflWeightRead(game: ESPNGame, vote: VoteResult | null, homeRate: number | null, awayRate: number | null) {
  let score = NFL_WEIGHTS.birthdateFit;
  const notes: string[] = [];
  if (homeRate != null && awayRate != null && homeRate !== awayRate) {
    const gap = homeRate - awayRate;
    const size = Math.abs(gap);
    const band = size >= 0.5 ? NFL_WEIGHTS.gap50 : size >= 0.4 ? NFL_WEIGHTS.gap40 : size >= 0.3 ? NFL_WEIGHTS.gap30 : size >= 0.15 ? NFL_WEIGHTS.gap15 : 0;
    score += Math.sign(gap) * band + gap * NFL_WEIGHTS.recordMargin;
    if (band) notes.push(`Record gap ${Math.round(size * 100)} weighs ${band} toward ${gap > 0 ? game.homeTeam : game.awayTeam}.`);
    notes.push(`Record margin ${NFL_WEIGHTS.recordMargin} on a ${Math.round(size * 100)} point gap.`);
  }
  const table = (ratings as { NFL?: Record<string, { elo: number }> }).NFL;
  const homeElo = table?.[game.homeTeam]?.elo;
  const awayElo = table?.[game.awayTeam]?.elo;
  const recordSide = homeRate != null && awayRate != null && homeRate !== awayRate ? Math.sign(homeRate - awayRate) : 0;
  const recordBand = homeRate != null && awayRate != null ? Math.abs(homeRate - awayRate) >= 0.15 : false;
  if (homeElo != null && awayElo != null && homeElo !== awayElo) {
    const ratingSide = homeElo > awayElo ? 1 : -1;
    const better = homeElo > awayElo ? game.homeTeam : game.awayTeam;
    if (recordBand && recordSide !== 0 && ratingSide !== recordSide) {
      notes.push(`Team rating leans ${better}, but the record gap is already a side, so the rating does not flip it.`);
    } else {
      score += ratingSide * NFL_WEIGHTS.teamRating;
      notes.push(`Team rating ${NFL_WEIGHTS.teamRating} toward ${better}.`);
    }
  }
  if (!game.neutralSite) {
    score += NFL_WEIGHTS.homeField;
    notes.push(`Home field ${NFL_WEIGHTS.homeField}.`);
  }
  const numKey = (value?: { compound: number; reduced: number }) => value ? (value.compound === 28 ? 28 : value.reduced) : null;
  const day = numKey(vote?.universalDay);
  const homeLp = numKey(vote?.reads.home.lp);
  const awayLp = numKey(vote?.reads.away.lp);
  if (day != null && homeLp != null && awayLp != null) {
    const homeWorst = learnedNumberRelation(homeLp, day) === "worst";
    const awayWorst = learnedNumberRelation(awayLp, day) === "worst";
    if (homeWorst !== awayWorst) {
      score += homeWorst ? -NFL_WEIGHTS.worstDay : NFL_WEIGHTS.worstDay;
      notes.push(`Life path worst-day pair is caution only against ${homeWorst ? game.homeTeam : game.awayTeam}. It does not flip the side.`);
    }
    const homeCore = compatStrength(homeLp, day);
    const awayCore = compatStrength(awayLp, day);
    if (homeCore !== awayCore) {
      const coreSide = homeCore > awayCore ? 1 : -1;
      const coreTeam = coreSide > 0 ? game.homeTeam : game.awayTeam;
      if (recordBand && recordSide !== 0 && coreSide !== recordSide) {
        notes.push(`Life-path core leans ${coreTeam}, but the record gap is already a side, so the core does not flip it.`);
      } else {
        score += coreSide * NFL_WEIGHTS.lifePathCore;
        notes.push(`Stronger life-path core ${NFL_WEIGHTS.lifePathCore} toward ${coreTeam}.`);
      }
    }
    const masters = new Set([11, 22, 33]);
    const homeMaster = masters.has(homeLp);
    const awayMaster = masters.has(awayLp);
    if (homeMaster !== awayMaster) {
      score += homeMaster ? NFL_WEIGHTS.master : -NFL_WEIGHTS.master;
      notes.push(`Master number ${NFL_WEIGHTS.master} on ${homeMaster ? game.homeTeam : game.awayTeam}.`);
    }
    const supportive = (left: number, right: number) => {
      const rel = learnedNumberRelation(left, right);
      return rel === "friend" || rel === "soulmate" || rel === "same";
    };
    const hostile = (left: number, right: number) => {
      const rel = learnedNumberRelation(left, right);
      return rel === "enemy" || rel === "worst";
    };
    const calendar = numKey(vote?.dayOfMonth);
    const gapWide = homeRate != null && awayRate != null && Math.abs(homeRate - awayRate) >= 0.3;
    const masterFounding = (lp: number, founded: number | null) => masters.has(lp) && !hostile(lp, day) && founded != null && calendar != null && supportive(founded, calendar) && !gapWide;
    const homeMasterDay = masterFounding(homeLp, numKey(vote?.reads.home.foundedDay));
    const awayMasterDay = masterFounding(awayLp, numKey(vote?.reads.away.foundedDay));
    if (homeMasterDay !== awayMasterDay) {
      score += homeMasterDay ? 9 : -9;
      notes.push(`Master number on a friendly founding day weighs 9 toward ${homeMasterDay ? game.homeTeam : game.awayTeam}.`);
    }
  }
  const team = (side: "home" | "away") => vote?.entities.find((entity) => entity.side === side && (entity.role === "Team" || entity.role === "Fighter"));
  const friendly = (entity?: EntityProfile) => {
    const personal = numKey(entity?.pd);
    if (day == null || personal == null) return false;
    const rel = learnedNumberRelation(personal, day);
    return rel === "friend" || rel === "soulmate" || rel === "same";
  };
  const homeFriend = friendly(team("home"));
  const awayFriend = friendly(team("away"));
  if (homeFriend !== awayFriend) score += homeFriend ? NFL_WEIGHTS.personalDayFriend : -NFL_WEIGHTS.personalDayFriend;
  notes.push("Full birthdate fit weighs 0.");
  return { score, notes };
}

function reportedLines(vote: VoteResult, side: "home" | "away", game: ESPNGame): string[] {
  return activeReportedCodes(vote, side, game.league, game.neutralSite ?? false).map((code) => `#${code.id} ${code.label} · ${code.wins}/${code.n} reported`);
}

export function buildRead(game: ESPNGame, vote: VoteResult | null, homeOuts: string[], awayOuts: string[], injuryFeed: boolean, weights: Weights, memory?: PatternMemory | null, injuries?: { home: PositionInjury[]; away: PositionInjury[] }): DeskRead {
  const buckets = symbolicEdges(vote);
  const factors: FactorRead[] = [];
  const homeRate = winRate(game.homeRecord);
  const awayRate = winRate(game.awayRecord);
  factors.push({
    key: "form",
    family: "sports",
    label: "Recent record",
    edge: homeRate == null || awayRate == null ? null : clamp(homeRate - awayRate),
    detail: homeRate == null || awayRate == null ? "Record is not on this feed." : `${game.awayAbbr || "Away"} ${game.awayRecord || "—"} · ${game.homeAbbr || "Home"} ${game.homeRecord || "—"}`,
    status: homeRate == null || awayRate == null ? "missing" : "confirmed",
  });
  factors.push({
    key: "home",
    family: "sports",
    label: "Home court",
    edge: game.neutralSite ? null : homeCourt(game),
    detail: game.neutralSite ? "Neutral site. Home court is not applied." : `${game.homeTeam} is home. That is a small edge, not a pick by itself.`,
    status: "confirmed",
  });
  factors.push({
    key: "injuries",
    family: "sports",
    label: "Injury report",
    edge: injuryFeed ? clamp((awayOuts.length - homeOuts.length) / 6) : null,
    detail: injuryFeed
      ? `Listed out or doubtful: ${game.awayAbbr || "Away"} ${awayOuts.length}, ${game.homeAbbr || "Home"} ${homeOuts.length}. This is the provider report, not a confirmed tip-off lineup.`
      : "Injury feed did not respond.",
    status: injuryFeed ? "unconfirmed" : "missing",
  });
  const homePrice = implied(game.odds.moneylineHome);
  const awayPrice = implied(game.odds.moneylineAway);
  factors.push({
    key: "market",
    family: "sports",
    label: "Market price",
    edge: homePrice == null || awayPrice == null ? null : clamp((homePrice - awayPrice) * 0.45),
    detail: homePrice == null || awayPrice == null
      ? "Moneyline is not posted on this feed."
      : `Implied ${game.awayAbbr || "Away"} ${Math.round(awayPrice * 100)}% · ${game.homeAbbr || "Home"} ${Math.round(homePrice * 100)}%. ${game.odds.book || "Listed price"}.`,
    status: homePrice == null || awayPrice == null ? "missing" : "confirmed",
  });
  for (const item of SYMBOL_FACTORS) {
    const bucket = buckets.get(item.key);
    const total = bucket ? bucket.home + bucket.away : 0;
    const detail = symbolDetail(item.key, vote, game);
    const lean = total ? (bucket!.home === bucket!.away ? " Even." : bucket!.home > bucket!.away ? ` Leans ${game.homeTeam}.` : ` Leans ${game.awayTeam}.`) : "";
    factors.push({
      key: item.key,
      family: "symbolic",
      label: item.label,
      edge: total ? clamp((bucket!.home - bucket!.away) / total) : detail ? 0 : null,
      detail: detail ? `${detail}${lean}` : `${item.label} is not on file, so it is not scored.`,
      status: detail ? "confirmed" : "missing",
    });
  }
  factors.push(
    { key: "rest", family: "sports", label: "Rest", edge: null, detail: "Days of rest are not on this feed, so rest does not move the read.", status: "missing" },
    { key: "matchup", family: "sports", label: "Matchup stats", edge: null, detail: "Team-versus-team stat splits are not on this feed, so they are not scored.", status: "missing" },
  );

  const gap = homeRate == null || awayRate == null ? null : homeRate - awayRate;
  const decodeSide = vote && vote.call !== "pass" && (vote.pick === "home" || vote.pick === "away") ? vote.pick : null;
  const recordSide = gap != null && gap !== 0 ? (gap > 0 ? "home" : "away") : null;
  const fights = Boolean(decodeSide && recordSide && decodeSide !== recordSide);
  const system = stackSide(vote);
  void system;
  void weights;
  let pick: "home" | "away" = vote?.pick === "away" ? "away" : "home";
  let pickName = vote ? (pick === "home" ? game.homeTeam : game.awayTeam) : "Unresolved";
  const decodeName = decodeSide == null ? "" : decodeSide === "home" ? game.homeTeam : game.awayTeam;
  let grade: Grade = vote?.call === "play" ? "Play" : "Lean";
  let avoid = (vote?.call ?? "pass") === "pass";
  let lineWhy = vote?.call === "play"
    ? `Two factors agree on ${pickName}. The line is not part of the score.`
    : vote?.call === "lean"
      ? `${pickName} is the lean.`
      : vote
        ? `Leaned to win: ${pickName}. The factors split, so pass.`
        : "No factor separates these teams.";
  let cascade: CascadeResult | null = null;
  let sim: CascadeSim | null = null;
  if (vote) {
    const rated = homeRate != null && awayRate != null && gamesPlayed(game.homeRecord) >= 4 && gamesPlayed(game.awayRecord) >= 4;
    cascade = runCascade(vote, { homeName: game.homeTeam, awayName: game.awayTeam, neutralSite: game.neutralSite ?? false, injuries, college: /College/.test(game.league), league: game.league, memory, statsEdge: rated ? clamp(homeRate! - awayRate!) : null, kickoffHour: venueLocalHour(game.startTime, game.venueCity, game.venue) });
    sim = cachedSim(cascade, `${game.league}|${game.id}`);
    pick = cascade.pick;
    pickName = pick === "home" ? game.homeTeam : game.awayTeam;
    avoid = false;
    grade = sim.confidence >= 70 ? "Strong" : sim.confidence >= 62 ? "Play" : "Lean";
    const decider = cascade.steps.find((step) => step.tier === cascade!.decider);
    lineWhy = `${cascade.deciderLabel}. ${decider?.detail ?? ""}`.trim();
  }
  const sideGap = gap == null ? null : pick === "home" ? gap : -gap;
  const sideSpread = spreadLine(game, pick);
  const totalLine = num(game.odds.overUnder);
  const udNum = vote?.universalDay?.reduced ?? null;
  const domNum = vote?.dayOfMonth?.reduced ?? null;
  const fastTempo = new Set([1, 3, 5, 33]);
  const grindTempo = new Set([2, 4, 6, 22]);
  const tempoScore = (udNum != null ? (fastTempo.has(udNum) ? 2 : grindTempo.has(udNum) ? -2 : 0) : 0)
    + (domNum != null ? (fastTempo.has(domNum) ? 1 : grindTempo.has(domNum) ? -1 : 0) : 0);
  const seenTotals = cascade?.ud != null ? memory?.totals.get(cascade.ud) : undefined;
  const learnedTotal = seenTotals && seenTotals.n >= 4 ? totalLean(memory, cascade!.ud) : null;
  const totalSide: "over" | "under" | "pass" = learnedTotal && learnedTotal.side !== "pass" ? learnedTotal.side : tempoScore >= 2 ? "over" : tempoScore <= -2 ? "under" : "pass";
  const totalGrade: Grade = totalSide === "pass" ? "Pass" : Math.abs(tempoScore) >= 3 && totalLine != null ? "Play" : "Lean";
  const totalSelection = totalSide === "pass"
    ? "No total lean"
    : totalLine != null
      ? `${totalSide === "over" ? "Over" : "Under"} ${totalLine}`
      : `Tempo leans ${totalSide === "over" ? "Over" : "Under"} (line not posted)`;
  const totalRange = learnedTotal && learnedTotal.side !== "pass" ? learnedTotal.detail : totalSide === "over"
    ? `Fast/volatile day tempo (UD ${udNum ?? "—"} · Day ${domNum ?? "—"}) favors scoring.`
    : totalSide === "under"
      ? `Steady/grind day tempo (UD ${udNum ?? "—"} · Day ${domNum ?? "—"}) favors defense.`
      : "Mixed day tempo — no total edge.";
  const spreadGrade: Grade = sideSpread == null ? "Pass" : !avoid && grade === "Play" ? "Play" : "Lean";
  if (vote && soccerMirrorWarning(game.league, vote)) factors.push({ key: "mirror-draw", family: "symbolic", label: "Soccer draw watch", edge: null, detail: "Matching team Life Paths: mirror-day draw caution. The side pick is a two-way lean, not a calibrated three-way forecast.", status: "unconfirmed" });
  const why = lineWhy;
  const edge = sideGap ?? (pick === "home" ? 0.08 : -0.08);
  const form = factors.find((factor) => factor.key === "form");
  const outsAgainst = pick === "home" ? homeOuts.length > awayOuts.length : awayOuts.length > homeOuts.length;
  const supports = cascade && sim
    ? [why, `${sim.iterations.toLocaleString("en-US")} runs: ${pickName} won ${sim.confidence}%.`, ...(cascade.agree ? [`${cascade.agree} lower ${cascade.agree === 1 ? "tier agrees" : "tiers agree"}.`] : []), ...cascade.hits.slice(0, 2).map((hit) => `${hit.label}: ${hit.wins}/${hit.n} in finished games.`)].slice(0, 5)
    : [why, ...(form && form.status === "confirmed" ? [`${form.label}: ${form.detail}`] : [])].slice(0, 3);
  const risks = [
    cascade
      ? cascade.against ? `${cascade.against} lower ${cascade.against === 1 ? "tier points" : "tiers point"} the other way. Order decides, so they do not flip the pick.` : "No lower tier points the other way."
      : avoid ? `Pass. ${pickName} is only the lean.` : "One side is ahead. That is the lean.",
    "Officiating, injuries during the game and game variance are not in the numbers.",
    ...((vote?.notes ?? []).some((note) => note.includes("caution") && note.includes(pickName)) ? ["An enemy number on this side is a caution. It is friction, not a loss."] : []),
    ...(fights && !cascade ? [`The number read likes ${decodeName}. The record does not.`] : []),
    ...(outsAgainst ? [`The injury list is longer on ${pickName}. That list is unconfirmed.`] : []),
  ].slice(0, 4);
  const markets: MarketCall[] = [
    {
      market: "moneyline",
      selection: vote || game.league === "NFL" ? pickName : "No side",
      side: pick,
      grade,
      featured: true,
      range: sim ? `${sim.confidence}% of ${sim.iterations.toLocaleString("en-US")} runs.` : avoid ? "Too close to stamp." : "The lean.",
      supports,
      risks,
    },
    {
      market: "spread",
      selection: sideSpread == null ? "No spread posted" : `${pickName} ${fmtSpread(sideSpread)}`,
      side: sideSpread == null ? "pass" : pick,
      grade: spreadGrade,
      featured: false,
      range: sideSpread == null ? "No spread on this feed." : `Predicted winner: ${pickName}.`,
      supports: sideSpread == null ? ["No spread on this feed."] : supports,
      risks,
    },
    {
      market: "total",
      selection: totalSelection,
      side: totalSide,
      grade: totalGrade,
      featured: false,
      range: `${totalRange} Predicted winner: ${pickName}.`,
      supports: totalSide === "pass" ? ["Total stays off the card."] : [totalRange, `Predicted winner: ${pickName}.`],
      risks: ["Day tempo describes pace and mood, not a guaranteed final score."],
    },
  ];
  return {
    edge,
    pick,
    pickName,
    factors,
    markets,
    missing: factors.filter((factor) => factor.status === "missing").map((factor) => factor.label),
    lean: cascade ? null : fights && decodeSide && pick !== decodeSide ? `Read · ${decodeName}` : null,
    avoid,
    ...(cascade && sim ? {
      cascade: { decider: cascade.decider, deciderLabel: cascade.deciderLabel, steps: cascade.steps, hits: cascade.hits.map((hit) => `${hit.label} · ${hit.status} ${hit.wins}/${hit.n}`), against: cascade.against, agree: cascade.agree, codes: cascade.codes, ud: cascade.ud, reported: { home: reportedLines(vote!, "home", game), away: reportedLines(vote!, "away", game) } },
      sim: { iterations: sim.iterations, homeWinPct: sim.homeWinPct, awayWinPct: sim.awayWinPct, confidence: sim.confidence },
    } : {}),
  };
}

const simCache = new Map<string, CascadeSim>();
function cachedSim(cascade: CascadeResult, key: string): CascadeSim {
  const id = `${key}|${cascade.chain.map((link) => `${link.side[0]}${link.hold.toFixed(4)}`).join(",")}`;
  const hit = simCache.get(id);
  if (hit) return hit;
  const sim = simulateCascade(cascade, key);
  if (simCache.size > 400) simCache.clear();
  simCache.set(id, sim);
  return sim;
}

function gamesPlayed(record?: string) {
  const parts = (record ?? "").match(/\d+/g);
  return parts ? parts.reduce((sum, part) => sum + Number(part), 0) : 0;
}

export function slateFingerprint(game: ESPNGame, homeOuts: string[], awayOuts: string[]) {
  return [game.startTime, (game.homeLeaders ?? []).join(","), (game.awayLeaders ?? []).join(","), homeOuts.join(","), awayOuts.join(",")].join("|");
}

export function snapshotId(league: string, gameId: string) {
  return `${league}|${gameId}`;
}

function scorePair(game: ESPNGame) {
  const home = Number(game.homeScore);
  const away = Number(game.awayScore);
  if (!Number.isFinite(home) || !Number.isFinite(away) || game.status !== "post") return null;
  return { home, away };
}

function markCall(call: MarketCall, home: number, away: number, odds: OddsBlock): GradeMark {
  if (call.grade === "Pass" || call.side === "pass") return "na";
  if (call.market === "moneyline") {
    if (home === away) return "push";
    const winner = home > away ? "home" : "away";
    return call.side === winner ? "hit" : "miss";
  }
  if (call.market === "spread") {
    let line = call.side === "home" ? num(odds.spreadHome) : num(odds.spreadAway);
    if (line == null) {
      const printed = call.selection.match(/([+-]?\d+(?:\.\d+)?)\s*$/);
      line = printed ? Number(printed[1]) : null;
    }
    if (line == null) return "na";
    const margin = call.side === "home" ? home - away : away - home;
    if (margin + line === 0) return "push";
    return margin + line > 0 ? "hit" : "miss";
  }
  const total = num(odds.overUnder);
  if (total == null) return "na";
  const sum = home + away;
  if (sum === total) return "push";
  const over = sum > total;
  return (call.side === "over") === over ? "hit" : "miss";
}

export function reconcileDesk(state: DeskState, league: string, date: string, rows: { game: ESPNGame; baseline: DeskRead; candidate: DeskRead; fingerprint: string }[]) {
  const calls = state.calls.slice();
  const ledger = (state.ledger ?? []).slice();
  let changed = false;
  for (const row of rows) {
    const id = snapshotId(league, row.game.id);
    const index = calls.findIndex((call) => call.id === id);
    const scores = scorePair(row.game);
    if (row.game.status === "pre") {
      const frozen = { read: row.baseline, weights: state.baseline.weights };
      const trial = { read: row.candidate, weights: state.candidate.weights };
      if (index < 0) {
        changed = true;
        calls.push({
          id, league, gameId: row.game.id, date, home: row.game.homeTeam, away: row.game.awayTeam,
          venue: [row.game.venue, row.game.venueCity].filter(Boolean).join(", "),
          startTime: row.game.startTime, odds: row.game.odds, fingerprint: row.fingerprint,
          capturedAt: new Date().toISOString(), engine: ENGINE, baselineVersion: state.baseline.id, candidateVersion: state.candidate.id,
          baseline: frozen, candidate: trial, updatedBecause: null, note: "", saved: false, result: null,
        });
      } else if (calls[index].fingerprint !== row.fingerprint && !calls[index].result) {
        changed = true;
        calls[index] = { ...calls[index], fingerprint: row.fingerprint, startTime: row.game.startTime, odds: row.game.odds, capturedAt: new Date().toISOString(), engine: ENGINE, baselineVersion: state.baseline.id, candidateVersion: state.candidate.id, baseline: frozen, candidate: trial, updatedBecause: "Start time or listed players changed before tip. The open read was refreshed." };
      } else if (calls[index].engine !== ENGINE && !calls[index].result) {
        changed = true;
        calls[index] = { ...calls[index], startTime: row.game.startTime, odds: row.game.odds, capturedAt: new Date().toISOString(), engine: ENGINE, baselineVersion: state.baseline.id, candidateVersion: state.candidate.id, baseline: frozen, candidate: trial, updatedBecause: calls[index].updatedBecause };
      } else if (!calls[index].result && calls[index].candidateVersion !== state.candidate.id) {
        changed = true;
        calls[index] = { ...calls[index], candidateVersion: state.candidate.id, candidate: trial };
      }
      continue;
    }
    if (index < 0 || !scores || calls[index].result) continue;
    changed = true;
    const saved = calls[index];
    const read = saved.baseline.read;
    if (read.cascade && read.cascade.ud != null && !ledger.some((entry) => entry.id === id)) {
      ledger.push({
        id, league, date: saved.date, ud: read.cascade.ud, home: read.cascade.codes.home, away: read.cascade.codes.away,
        winner: scores.home === scores.away ? "tie" : scores.home > scores.away ? "home" : "away",
        total: scores.home + scores.away,
        ...(read.pick === "home" || read.pick === "away" ? { pick: read.pick, decider: read.cascade.decider } : {}),
      });
    }
    calls[index] = {
      ...saved,
      result: {
        homeScore: scores.home,
        awayScore: scores.away,
        gradedAt: new Date().toISOString(),
        markets: saved.baseline.read.markets.map((market) => ({
          market: market.market,
          baseline: markCall(market, scores.home, scores.away, saved.odds),
          candidate: markCall(saved.candidate.read.markets.find((item) => item.market === market.market) ?? market, scores.home, scores.away, saved.odds),
        })),
      },
    };
  }
  return changed ? { ...state, calls, ledger } : state;
}
