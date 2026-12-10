// The ordered sports cascade: every game resolves to a winner. Tiers are read top-down and the
// first tier that names a side decides. Lower tiers never reverse a higher one. Pattern memory
// (real finished games only) can overrule the order only when its strong codes all agree.
import { dayRel, matchupRel, chartKey, relWord } from "./sports-compat-chart";
import { patternHits, patternNet, tierHold, type PatternHit, type PatternMemory, type PatternSide } from "./sports-patterns";
import { signRelation, type EntityProfile, type Num, type VoteResult } from "./vote-decode";

export type CascadeTier = "patterns" | "day" | "head" | "starter" | "coach" | "chinese" | "founding" | "seasoning" | "home";

export const TIER_LABEL: Record<CascadeTier, string> = {
  patterns: "Pattern memory",
  day: "Universal Day and team Life Path",
  head: "Head-to-head chart",
  starter: "Starter on the day",
  coach: "Coach on the day",
  chinese: "Chinese signs",
  founding: "Founding date and city",
  seasoning: "Seasoning",
  home: "Home side",
};

/** Starting hold rate per tier before any results are on file. Order, not size, decides picks. */
const TIER_FALLBACK: Record<CascadeTier, number> = {
  patterns: 0.66, day: 0.62, head: 0.6, starter: 0.59, coach: 0.57, chinese: 0.56, founding: 0.55, seasoning: 0.53, home: 0.52,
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
    const h = dayRel(chartKey(get(home)), ud), a = dayRel(chartKey(get(away)), ud);
    const side = cmp(h, a);
    if (side) return { side, detail: `${home.name} ${name} ${show(get(home))} is ${relWord(h)} to the day; ${away.name} ${name} ${show(get(away))} is ${relWord(a)}. ${names[side]} takes it.` };
  }
  return { side: null, detail: `${home.name} and ${away.name} sit the same on the day.` };
}

export function gameCodes(vote: VoteResult): { home: string[]; away: string[]; ud: number | null } {
  const ud = chartKey(vote.universalDay);
  const out = { home: [] as string[], away: [] as string[] };
  for (const side of ["home", "away"] as const) {
    const other = side === "home" ? "away" : "home";
    const lp = chartKey(vote.reads[side].lp), opp = chartKey(vote.reads[other].lp);
    const codes = out[side];
    codes.push(`venue:${side}|ud:${ud}`);
    if (lp != null) {
      codes.push(`lp:${lp}|ud:${ud}`);
      if (opp != null && opp !== lp) codes.push(`lp:${lp}|vs-lp:${opp}`);
    }
    if (vote.reads[side].sign) codes.push(`sign:${vote.reads[side].sign}|ud:${ud}`);
    const starter = person(vote, side, STARTER_ROLES), coach = person(vote, side, COACH_ROLES);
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
}

export function runCascade(vote: VoteResult, opts: CascadeOptions): CascadeResult {
  const names = { home: opts.homeName, away: opts.awayName };
  const ud = chartKey(vote.universalDay), dom = chartKey(vote.dayOfMonth);
  const homeLp = chartKey(vote.reads.home.lp), awayLp = chartKey(vote.reads.away.lp);
  const steps: CascadeStep[] = [];
  const add = (tier: CascadeTier, side: PatternSide | null, detail: string) => steps.push({ tier, label: TIER_LABEL[tier], side, detail });

  // Tier 1 — team Life Path on the Universal Day; an even read goes to the secondary (calendar) day.
  {
    const h = dayRel(homeLp, ud), a = dayRel(awayLp, ud);
    let side = cmp(h, a);
    let detail = homeLp == null || awayLp == null
      ? "A team has no founding date on file."
      : `Universal Day ${ud}. ${names.home} ${show(vote.reads.home.lp)} is ${relWord(h)}; ${names.away} ${show(vote.reads.away.lp)} is ${relWord(a)}.`;
    if (!side && homeLp != null && awayLp != null) {
      const h2 = dayRel(homeLp, dom), a2 = dayRel(awayLp, dom);
      side = cmp(h2, a2);
      detail += side ? ` Even on the day, so the secondary day ${dom} decides: ${names[side]}.` : ` Even on the secondary day ${dom} too.`;
    }
    add("day", side, detail);
  }
  // Tier 2 — who beats whom on the chart.
  {
    const rel = matchupRel(homeLp, awayLp);
    add("head", rel > 0 ? "home" : rel < 0 ? "away" : null, homeLp == null || awayLp == null ? "A team has no founding date on file." : rel === 0 ? `${homeLp} against ${awayLp} is even on the chart.` : `${rel > 0 ? homeLp : awayLp} beats ${rel > 0 ? awayLp : homeLp} on the chart: ${names[rel > 0 ? "home" : "away"]}.`);
  }
  // Tier 3 — starter, then coach.
  {
    const s = personOnDay(person(vote, "home", STARTER_ROLES), person(vote, "away", STARTER_ROLES), ud, "starter", names);
    add("starter", s.side, s.detail);
    const c = personOnDay(person(vote, "home", COACH_ROLES), person(vote, "away", COACH_ROLES), ud, "coach", names);
    add("coach", c.side, c.detail);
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
  // Tier 6 — seasoning: first letter against the day. Only reached when everything above is even.
  {
    const h = dayRel(chartKey(vote.reads.home.name), ud), a = dayRel(chartKey(vote.reads.away.name), ud);
    const side = cmp(h, a);
    add("seasoning", side, `First letters: ${names.home} ${show(vote.reads.home.name)}, ${names.away} ${show(vote.reads.away.name)} on a ${ud} day.${side ? ` ${names[side]}.` : " Even."}`);
  }
  add("home", "home", opts.neutralSite ? `Every tier is even. ${names.home} is the listed home side.` : `Every tier is even. ${names.home} is at home.`);

  const codes = gameCodes(vote);
  const hits = patternHits(opts.memory, codes.home, codes.away);
  const net = patternNet(hits);
  const forHome = hits.filter((hit) => (hit.side === "home") === (hit.status === "Lock")).length;
  const unanimous = hits.length >= 2 && (forHome === hits.length || forHome === 0);
  if (unanimous) {
    const side: PatternSide = net > 0 ? "home" : "away";
    steps.unshift({ tier: "patterns", label: TIER_LABEL.patterns, side, detail: `${hits.length} strong codes from finished games all point to ${names[side]}: ${hits.map((hit) => `${hit.label} (${hit.wins}/${hit.n})`).join("; ")}.` });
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

/**
 * Exactly 1,000,000 runs of the cascade itself. In each run the deciding tier holds with its rate;
 * when it breaks, the next tier that names a side is tried, and so on, ending on a coin flip.
 * The first link is the pick and holds above 50%, so the simulated winner always matches the card.
 */
export function simulateCascade(cascade: Pick<CascadeResult, "chain" | "pick">, key: string, iterations = CASCADE_ITERATIONS): CascadeSim {
  let a = seedOf(key) >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sides = cascade.chain.map((link) => (link.side === "home" ? 1 : 0));
  const holds = cascade.chain.map((link) => link.hold);
  const n = sides.length;
  let homeWins = 0;
  for (let i = 0; i < iterations; i++) {
    let won = -1;
    for (let k = 0; k < n; k++) {
      if (rand() < holds[k]!) { won = sides[k]!; break; }
    }
    if (won < 0) won = rand() < 0.5 ? 1 : 0;
    homeWins += won;
  }
  const awayWins = iterations - homeWins;
  const homeWinPct = Number(((homeWins / iterations) * 100).toFixed(1));
  const awayWinPct = Number((100 - homeWinPct).toFixed(1));
  return { iterations, homeWins, awayWins, homeWinPct, awayWinPct, confidence: cascade.pick === "home" ? homeWinPct : awayWinPct, simPick: homeWins >= awayWins ? "home" : "away" };
}
