import { solarClosing } from "./sports-solar";
// The ordered sports cascade: every game resolves to a winner. Tiers are read top-down and the
// first tier that names a side decides. Lower tiers never reverse a higher one. Pattern memory
// (real finished games only) can overrule the order only when its strong codes all agree.
import { jerseyAlchemy, calendarMirror, luckyOnDay, sevenDayInjuryCount, collegeUsageRead, type PositionInjury } from "./sports-final-rules";
import { sportsNameReading } from "./sports-name-reading";
import { dayRel, dayPercent, chartRead, matchupRel, chartKey, relWord } from "./sports-compat-chart";
import { patternHits, patternNet, tierHold, type PatternHit, type PatternMemory, type PatternSide } from "./sports-patterns";
import { signRelation, type EntityProfile, type Num, type VoteResult } from "./vote-decode";

export type CascadeTier = "injury" | "college" | "patterns" | "day" | "head" | "starter" | "coach" | "chinese" | "founding" | "closing" | "seasoning" | "home";

export const TIER_LABEL: Record<CascadeTier, string> = {
  injury: "7-day positional injury filter",
  college: "Top-two usage scorers",
  patterns: "Pattern memory",
  head: "Head-to-head chart",
  day: "Universal Day and team Life Path",
  starter: "Starter on the day",
  coach: "Coach on the day",
  chinese: "Chinese signs",
  founding: "Founding date and city",
  closing: "Closing hour",
  seasoning: "Seasoning",
  home: "Home side",
};

/** Starting hold rate per tier before any results are on file. Order, not size, decides picks. */
const TIER_FALLBACK: Record<CascadeTier, number> = {
  injury: 0.55, college: 0.57, patterns: 0.66, head: 0.62, day: 0.6, starter: 0.59, coach: 0.57, chinese: 0.56, founding: 0.55, closing: 0.54, seasoning: 0.53, home: 0.52,
};

export interface CascadeStep {
  tier: CascadeTier;
  label: string;
  side: PatternSide | null;
  detail: string;
}

export interface CascadeResult {
  pick: PatternSide;
  decider: CascadeTier;
  deciderLabel: string;
  steps: CascadeStep[];
  /** Tiers below the decider that point the other way. */
  against: number;
  agree: number;
  hits: PatternHit[];
  codes: { home: string[]; away: string[] };
  ud: number | null;
  /** Ordered chain for the simulator: each link holds with its probability, else the next is tried. */
  chain: { side: PatternSide; hold: number; tier: CascadeTier }[];
}

const STARTER_ROLES = new Set(["quarterback", "pitcher", "goalie"]);
const COACH_ROLES = new Set(["coach", "manager"]);

function person(vote: VoteResult, side: PatternSide, roles: Set<string>): EntityProfile | undefined {
  return vote.entities.find((e) => e.side === side && roles.has(e.role) && e.lp);
}

/** Pro basketball has no starter position on file: the team's listed key player stands in the starter tier. */
export function keyPlayerStarts(league?: string | null): boolean {
  return league === "NBA" || league === "WNBA";
}
/** The starter read for a side. A key player only counts when he is the first player listed and is dated; nobody is substituted for him. */
function starterOf(vote: VoteResult, side: PatternSide, league?: string | null): EntityProfile | undefined {
  const starter = person(vote, side, STARTER_ROLES);
  if (starter || !keyPlayerStarts(league)) return starter;
  const key = vote.entities.find((e) => e.side === side && e.role === "player");
  return key?.lp ? key : undefined;
}

function cmp(home: number, away: number): PatternSide | null {
  return home === away ? null : home > away ? "home" : "away";
}

function show(n?: Num | null) {
  if (!n) return "—";
  return n.compound === n.reduced ? `${n.reduced}` : `${n.compound}/${n.reduced}`;
}

/** Life Path first, then Personal Year, then Personal Month, each against the Universal Day. */
function personOnDay(home: EntityProfile | undefined, away: EntityProfile | undefined, ud: number | null, word: string, names: { home: string; away: string }) {
  if (!home && !away) return { side: null, detail: `No dated ${word} on either side.` };
  if (!home || !away) return { side: null, detail: `${(home ?? away)!.name} is dated; the other ${word} has no birthday on file, so this tier is skipped.` };
  const reads: [string, (e: EntityProfile) => Num | undefined][] = [["Life Path", (e) => e.lp], ["Personal Year", (e) => e.py], ["Personal Month", (e) => e.pm]];
  for (const [name, get] of reads) {
    const h = chartRead(chartKey(get(home)), ud), a = chartRead(chartKey(get(away)), ud);
    const side = cmp(h.percent, a.percent);
    if (side) return { side, detail: `${home.name} ${name} ${show(get(home))} is ${h.word} to the day (${h.percent}%); ${away.name} ${name} ${show(get(away))} is ${a.word} (${a.percent}%). ${names[side]} takes it.` };
  }
  return { side: null, detail: `${home.name} and ${away.name} sit the same on the day.` };
}

const CLOSING_HOURS = [1, 8, 9, 11];
function clock(hour24: number) {
  const hour = ((Math.trunc(hour24) % 24) + 24) % 24;
  return hour % 12 || 12;
}
function hourLabel(hour24: number) {
  const hour = ((Math.trunc(hour24) % 24) + 24) % 24;
  return `${clock(hour)} ${hour < 12 ? "AM" : "PM"}`;
}
/** Scheduled close of regulation on the venue clock: kickoff plus three hours. Overtime never moves it. */
export function closingHour(kickoffHour: number | null | undefined): number | null {
  return kickoffHour == null || !Number.isFinite(kickoffHour) ? null : clock(kickoffHour + 3);
}

export function gameCodes(vote: VoteResult, kickoffHour?: number | null, league?: string | null): { home: string[]; away: string[]; ud: number | null } {
  kickoffHour = solarClosing(vote.solarTiming)?.kickoff ?? kickoffHour;
  const ud = chartKey(vote.universalDay);
  const out = { home: [] as string[], away: [] as string[] };
  for (const side of ["home", "away"] as const) {
    const other = side === "home" ? "away" : "home";
    const lp = chartKey(vote.reads[side].lp), opp = chartKey(vote.reads[other].lp);
    const codes = out[side];
    codes.push(`venue:${side}|ud:${ud}`);
    if (kickoffHour != null) codes.push(`venue:${side}|window:${hourLabel(kickoffHour)}`);
    if (lp != null) {
      codes.push(`lp:${lp}|ud:${ud}`);
      if (opp != null && opp !== lp) codes.push(`lp:${lp}|vs-lp:${opp}`);
    }
    if (vote.reads[side].sign) codes.push(`sign:${vote.reads[side].sign}|ud:${ud}`);
    const starter = starterOf(vote, side, league), coach = person(vote, side, COACH_ROLES);
    if (starter) codes.push(`starter-lp:${chartKey(starter.lp)}|ud:${ud}`);
    if (coach) codes.push(`coach-lp:${chartKey(coach.lp)}|ud:${ud}`);
  }
  return { ...out, ud };
}

export interface CascadeOptions {
  homeName: string;
  awayName: string;
  neutralSite?: boolean;
  memory?: PatternMemory | null;
  /** Pregame stats edge toward home (-1..1); it only shapes confidence, never the pick. */
  statsEdge?: number | null;
  /** Kickoff hour on the venue clock, 0–23. Without it the closing-hour tier is skipped. */
  kickoffHour?: number | null;
  injuries?: { home: PositionInjury[]; away: PositionInjury[] };
  college?: boolean;
  /** League name; in pro basketball the listed key player is read in the starter tier. */
  league?: string | null;
  usageLeaders?: { home: string[]; away: string[] };
}

export function runCascade(vote: VoteResult, opts: CascadeOptions): CascadeResult {
  const names = { home: opts.homeName, away: opts.awayName };
  const ud = chartKey(vote.universalDay), dom = chartKey(vote.dayOfMonth);
  const homeLp = chartKey(vote.reads.home.lp), awayLp = chartKey(vote.reads.away.lp);
  const steps: CascadeStep[] = [];
  const add = (tier: CascadeTier, side: PatternSide | null, detail: string) => steps.push({ tier, label: TIER_LABEL[tier], side, detail });

  if (opts.injuries && ud === 7) {
    const h = sevenDayInjuryCount(ud, opts.injuries.home), a = sevenDayInjuryCount(ud, opts.injuries.away);
    const side = (h >= 2) !== (a >= 2) ? (h >= 2 ? "away" : "home") : null;
    add("injury", side, `User 7-day filter: ${h} home and ${a} away OL/DB players listed Out. Two or more triggers a fade; the reported 83.3% has not been independently verified.`);
  }
  // Tier 1 — the two Life Paths against each other on the percentage chart. The chart is mutual for most pairs, so this is often even.
  {
    const rel = matchupRel(homeLp, awayLp);
    const hv = chartRead(homeLp, awayLp), av = chartRead(awayLp, homeLp);
    const pair = `${names.home} ${homeLp} reads ${names.away} ${awayLp} as ${hv.word} (${hv.percent}%); ${names.away} reads back ${av.word} (${av.percent}%).`;
    add("head", rel > 0 ? "home" : rel < 0 ? "away" : null, homeLp == null || awayLp == null ? "A team has no founding date on file." : rel === 0 ? `${pair} Even, so the next tier decides.` : `${pair} ${names[rel > 0 ? "home" : "away"]} has the edge.`);
  }
  // Tier 2 — team Life Path on the Universal Day; an even read goes to the secondary (calendar) day.
  {
    const h = chartRead(homeLp, ud), a = chartRead(awayLp, ud);
    let side = homeLp == null || awayLp == null ? null : cmp(h.percent, a.percent);
    let detail = homeLp == null || awayLp == null
      ? "A team has no founding date on file."
      : `Universal Day ${ud}. ${names.home} ${show(vote.reads.home.lp)} is ${h.word} (${h.percent}%); ${names.away} ${show(vote.reads.away.lp)} is ${a.word} (${a.percent}%).`;
    if (!side && homeLp != null && awayLp != null) {
      const h2 = dayPercent(homeLp, dom), a2 = dayPercent(awayLp, dom);
      side = cmp(h2, a2);
      detail += side ? ` Even on the day, so the secondary day ${dom} decides: ${names[side]}.` : ` Even on the secondary day ${dom} too.`;
    }
    add("day", side, detail);
  }
  // Tier 3 — starter, then coach.
  {
    const s = personOnDay(starterOf(vote, "home", opts.league), starterOf(vote, "away", opts.league), ud, keyPlayerStarts(opts.league) ? "key player" : "starter", names);
    const c = personOnDay(person(vote, "home", COACH_ROLES), person(vote, "away", COACH_ROLES), ud, "coach", names);
    if (opts.college) {
      add("coach", c.side, c.detail);
      const h = collegeUsageRead(vote.entities.filter(e => e.side === "home"), opts.usageLeaders?.home ?? [], ud);
      const a = collegeUsageRead(vote.entities.filter(e => e.side === "away"), opts.usageLeaders?.away ?? [], ud);
      add("college", h.fit == null || a.fit == null ? null : cmp(h.fit, a.fit), h.fit == null || a.fit == null ? "Top-two usage scorers or approved birthdays are missing; roster order is not usage order." : `Top-two usage day alignment: home ${h.fit}, away ${a.fit}.`);
    } else {
      add("starter", s.side, s.detail);
      add("coach", c.side, c.detail);
    }
  }
  // Tier 4 — Chinese layer: enemy year is the heaviest thing in it, then sign against the game year and month.
  {
    const hs = vote.reads.home.sign, as = vote.reads.away.sign;
    let side: PatternSide | null = null;
    let detail = "A team has no founding sign on file.";
    if (hs && as) {
      const hEnemy = vote.reads.home.enemyYear, aEnemy = vote.reads.away.enemyYear;
      if (hEnemy !== aEnemy) {
        side = hEnemy ? "away" : "home";
        detail = `${names[hEnemy ? "home" : "away"]} (${hEnemy ? hs : as}) is in its enemy year, the ${vote.yearSign}. ${names[side]} takes it.`;
      } else {
        const score = (rel: string) => (rel === "friend" ? 1 : rel === "enemy" ? -1 : 0);
        side = cmp(score(signRelation(hs, vote.yearSign)), score(signRelation(as, vote.yearSign)))
          ?? cmp(score(signRelation(hs, vote.monthSign)), score(signRelation(as, vote.monthSign)));
        const pair = signRelation(hs, as);
        detail = `${names.home} ${hs} against ${names.away} ${as}: ${pair === "enemy" ? "a clash" : pair === "friend" ? "friendly" : "neutral"}. Game year ${vote.yearSign}, month ${vote.monthSign}.${side ? ` ${names[side]} sits better with them.` : " Neither sits better."}`;
      }
    }
    add("chinese", side, detail);
  }
  // Tier 5 — founding day against the calendar day, then the host city on the day.
  {
    const hf = chartKey(vote.reads.home.foundedDay), af = chartKey(vote.reads.away.foundedDay);
    let side = cmp(dayRel(hf, dom), dayRel(af, dom));
    let detail = hf == null || af == null ? "A founding day is missing." : `Founding days ${show(vote.reads.home.foundedDay)} (${names.home}) and ${show(vote.reads.away.foundedDay)} (${names.away}) against calendar day ${dom}.`;
    if (!side && !opts.neutralSite) {
      const city = vote.entities.find((e) => e.role === "City" && e.lp);
      const rel = city ? dayRel(chartKey(city.lp), ud) : 0;
      if (city && rel !== 0) {
        side = rel > 0 ? "home" : "away";
        detail += ` Host city ${city.name} ${show(city.lp)} is ${relWord(rel)} to the day.`;
      }
    }
    add("founding", side, detail + (side ? ` ${names[side]}.` : " Even."));
  }
  // Closing hour — only 1, 8, 9 and 11 are finishing hours; the team whose Life Path matches or sits friendlier with it closes.
  {
    const solar = solarClosing(vote.solarTiming);
    const close = solar?.hour ?? closingHour(opts.kickoffHour);
    let side: PatternSide | null = null;
    let detail = "No venue kickoff time on file, so the closing hour is not read.";
    if (close != null) {
      if (!CLOSING_HOURS.includes(close)) detail = `The game closes in the ${close} hour, which is not a finishing hour (1, 8, 9, 11).`;
      else {
        const fit = (lp: number | null) => (lp == null ? 0 : lp === close ? 2 : dayRel(lp, close));
        side = cmp(fit(homeLp), fit(awayLp));
        detail = `The game closes in the ${close} hour, a finishing hour. ${side ? `${names[side]} fits it better.` : "Neither team fits it better."}`;
      }
    }
    detail += solar ? ` Scheduled close ${solar.label}, at longitude ${vote.solarTiming?.longitude} using ${vote.solarTiming?.regulationMinutes} minutes; actual stoppages and overtime are not predicted.` : " Venue wall-clock estimate (+3h); confirmed solar settings are missing.";
    add("closing", side, detail);
  }
  // Tier 6 — seasoning: first letter against the day. Only reached when everything above is even.
  {
    const h = dayRel(chartKey(vote.reads.home.name), ud), a = dayRel(chartKey(vote.reads.away.name), ud);
    const hv = sportsNameReading(names.home).firstVowel, av = sportsNameReading(names.away).firstVowel;
    const jerseyFit = (side: PatternSide) => vote.entities.filter(e => e.side === side && e.jersey).reduce((s, e) => s + dayRel(jerseyAlchemy(e.jersey), ud), 0);
    // Day mirror and lucky-number day sit last: they only break a tie nothing above could.
    const calendarDay = vote.dayOfMonth?.compound ?? null;
    const onSide = (side: PatternSide) => vote.entities.filter(e => e.side === side);
    const mirrorFit = (side: PatternSide) => onSide(side).reduce((s, e) => s + calendarMirror(e.jersey, calendarDay), 0);
    const lucky = { home: luckyOnDay(onSide("home"), calendarDay), away: luckyOnDay(onSide("away"), calendarDay) };
    const side = !vote.reads.home.name || !vote.reads.away.name ? null : cmp(h, a) ?? cmp(dayRel(chartKey(hv), ud), dayRel(chartKey(av), ud)) ?? cmp(jerseyFit("home"), jerseyFit("away")) ?? cmp(mirrorFit("home"), mirrorFit("away")) ?? cmp(lucky.home.length, lucky.away.length);
    const mirrors = vote.entities.filter(e => calendarMirror(e.jersey, calendarDay)).map(e => `${e.name} #${e.jersey} ${calendarMirror(e.jersey, calendarDay) === 2 ? "is" : "reduces to"} the ${calendarDay}th`).join("; ");
    const luckyNames = [...lucky.home, ...lucky.away].join(", ");
    const jerseys = vote.entities.filter(e => e.jersey).map(e => `${e.name} #${e.jersey}→${jerseyAlchemy(e.jersey)}`).join("; ");
    add("seasoning", side, `First letters: ${names.home} ${show(vote.reads.home.name)}, ${names.away} ${show(vote.reads.away.name)} on a ${ud} day. First vowels ${show(hv)} / ${show(av)}.${jerseys ? ` Jersey alchemy: ${jerseys}.` : " No jerseys on file."}${mirrors ? ` Day mirror: ${mirrors}.` : ""}${luckyNames ? ` Lucky number ${calendarDay} on the ${calendarDay}th: ${luckyNames}.` : ""}${side ? ` ${names[side]}.` : " Even."}`);
  }
  add("home", "home", opts.neutralSite ? `Every tier is even. ${names.home} is the listed home side.` : `Every tier is even. ${names.home} is at home.`);

  const codes = gameCodes(vote, solarClosing(vote.solarTiming)?.kickoff ?? opts.kickoffHour, opts.league);
  const hits = patternHits(opts.memory, codes.home, codes.away);
  const net = patternNet(hits);
  // Kickoff-window codes only shape confidence; they never join the codes that can lead a pick.
  const leading = hits.filter((hit) => !hit.code.includes("window:"));
  const forHome = leading.filter((hit) => (hit.side === "home") === (hit.status === "Lock")).length;
  const unanimous = leading.length >= 2 && (forHome === leading.length || forHome === 0);
  if (unanimous) {
    const side: PatternSide = forHome > 0 ? "home" : "away";
    steps.unshift({ tier: "patterns", label: TIER_LABEL.patterns, side, detail: `${leading.length} strong codes from finished games all point to ${names[side]}: ${leading.map((hit) => `${hit.label} (${hit.wins}/${hit.n})`).join("; ")}.` });
  }

  const first = steps.find((step) => step.side)!;
  const pick = first.side!;
  const below = steps.slice(steps.indexOf(first) + 1).filter((step) => step.side && step.tier !== "home");
  const against = below.filter((step) => step.side !== pick).length;
  const agree = below.filter((step) => step.side === pick).length;
  const chain = steps.filter((step) => step.side).map((step) => ({ side: step.side!, tier: step.tier, hold: tierHold(opts.memory, step.tier, TIER_FALLBACK[step.tier]) }));
  // Strong codes that are not unanimous still move confidence on the deciding link.
  if (!unanimous && chain[0]) {
    const lean = pick === "home" ? net : -net;
    chain[0] = { ...chain[0], hold: Math.max(0.51, Math.min(0.92, chain[0].hold + 0.03 * lean)) };
  }
  const stats = opts.statsEdge ?? 0;
  if (Math.abs(stats) >= 0.02) chain.splice(chain.length - 1, 0, { side: stats > 0 ? "home" : "away", tier: "home", hold: Math.min(0.85, 0.5 + Math.abs(stats) / 2) });
  return { pick, decider: first.tier, deciderLabel: first.label, steps, against, agree, hits, codes: { home: codes.home, away: codes.away }, ud, chain };
}

export interface CascadeSim {
  iterations: number;
  homeWins: number;
  awayWins: number;
  homeWinPct: number;
  awayWinPct: number;
  /** Win share of the cascade pick, 0–100. */
  confidence: number;
  simPick: PatternSide;
}

export const CASCADE_ITERATIONS = 1_000_000;

function seedOf(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return h || 1337;
}

/** Chance the pick wins: the deciding tier's hold rate, nudged by the tiers below it. Agreement never compounds toward certainty. */
export function pickChance(chain: CascadeResult["chain"]): number {
  const lead = chain[0];
  if (!lead) return 0.51;
  let p = lead.hold;
  let step = 0.3;
  for (const link of chain.slice(1)) {
    p += (link.side === lead.side ? 1 : -1) * (link.hold - 0.5) * step;
    step *= 0.8;
  }
  return Math.max(0.51, Math.min(0.9, p));
}

/**
 * Exactly 1,000,000 runs. Each run the pick wins with the chance its deciding tier has held in finished
 * games, adjusted by the tiers below it. That chance stays above 50%, so the simulated winner always matches the card.
 */
export function simulateCascade(cascade: Pick<CascadeResult, "chain" | "pick">, key: string, iterations = CASCADE_ITERATIONS): CascadeSim {
  let a = seedOf(key) >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const chance = pickChance(cascade.chain);
  let pickWins = 0;
  for (let i = 0; i < iterations; i++) if (rand() < chance) pickWins += 1;
  const homeWins = cascade.pick === "home" ? pickWins : iterations - pickWins;
  const awayWins = iterations - homeWins;
  const homeWinPct = Number(((homeWins / iterations) * 100).toFixed(1));
  const awayWinPct = Number((100 - homeWinPct).toFixed(1));
  return { iterations, homeWins, awayWins, homeWinPct, awayWinPct, confidence: cascade.pick === "home" ? homeWinPct : awayWinPct, simPick: homeWins >= awayWins ? "home" : "away" };
}
