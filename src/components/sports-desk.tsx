import { PlayerPropsBoard } from "./player-props-board";
import { SportsDepthSettings } from "./sports-depth-settings";
import { DailyRoutine } from "./daily-routine";
import { memo, startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarDays, ChevronRight, Clock, Database, MapPin, Search, Star } from "lucide-react";
import { Link, useLocation, useSearch } from "@/lib/wouter";
import { fetchESPNGames, fetchOuts, type ESPNGame } from "@/lib/espn";
import { buildSportsInput } from "@/lib/sports-matchup";
import { runVotes } from "@/lib/vote-decode";
import { ingestSportsFeed, useSportsCatalog } from "@/lib/sports-catalog";
import { buildPatternMemory, patternLabel, type LedgerRow, type PatternMemory } from "@/lib/sports-patterns";
import { loadPatternSeeds } from "@/lib/sports-pattern-seed";
import { TIER_LABEL, type CascadeTier } from "@/lib/sports-cascade";
import { SportsFutures } from "./sports-futures";
import { REPORTED_CODES, REPORTED_EXTRA_CODES, REPORTED_TIER_NAMES, OBSERVED_DAY_CODES } from "@/lib/sports-baseline-codes";
import { fetchAutoMatchup, type AutoMatchup } from "@/lib/espn-auto";
import { parsePositionInjuries, type PositionInjury } from "@/lib/sports-final-rules";
import heroImage from "@/assets/sauce-hero.jpg.asset.json";
import stadiumImage from "@/assets/sauce-stadium.jpg.asset.json";
import { centralDateParts } from "@/lib/sports-pregame-record";
import {
  buildRead,
  emptyDesk,
  loadDesk,
  reconcileDesk,
  sameWeights,
  saveDesk,
  slateFingerprint,
  snapshotId,
  type DeskRead,
  type DeskState,
  type Weights,
} from "@/lib/sports-desk";
import { FullDecode, computeFullDecode, parseDob } from "./FullDecode";
import { getTeamMeta } from "@/lib/sports-data";
import { espnFetch, getLeagueInfo } from "@/lib/espn";
import { parseConfirmedStarters, type MatchupStarters, type StarterSummary } from "@/lib/espn-lineups";
import { fetchRotoWireGoaliesForEvent } from "@/lib/rotowire-nhl";

const SPORTS = [
  { id: "NBA", label: "NBA", leagues: ["NBA"] },
  { id: "NFL", label: "NFL", leagues: ["NFL"] },
  { id: "NHL", label: "NHL", leagues: ["NHL"] },
  { id: "MLB", label: "MLB", leagues: ["MLB"] },
  { id: "Soccer", label: "Soccer", leagues: ["Premier League", "La Liga", "MLS", "Serie A", "Bundesliga", "UCL"] },
  { id: "College", label: "College", leagues: ["College Football", "College Basketball"] },
];

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function shift(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return iso(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}
function kick(isoTime?: string) {
  const time = new Date(isoTime || "");
  if (Number.isNaN(time.getTime())) return "Time not posted";
  return time.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";
}
function marketLabel(market: string) {
  if (market === "moneyline") return "Moneyline";
  if (market === "spread") return "Spread";
  if (market === "total") return "Total";
  return market;
}
function bestPlay(read: DeskRead) {
  const featured = read.markets.find((market) => market.featured);
  if (featured) return featured;
  const rank = { Strong: 3, Play: 2, Lean: 1, Pass: 0 };
  return [...read.markets].sort((a, b) => rank[b.grade] - rank[a.grade] || a.market.localeCompare(b.market))[0];
}

type SlateRow = {
  game: ESPNGame;
  homeOuts: string[];
  awayOuts: string[];
  fingerprint: string;
  baseline: DeskRead;
  candidate: DeskRead;
  undated: { team: string; name: string; role: string }[];
};

function scoreGame(game: ESPNGame, year: number, month: number, day: number, league: string, catalog: ReturnType<typeof useSportsCatalog>, outs: Record<string, string[]>, injuryFeed: boolean, baseline: Weights, candidate: Weights, weightsSame: boolean, memory: PatternMemory | null, auto?: AutoMatchup, injuries?: Record<string, PositionInjury[]>): SlateRow {
  const homeOuts = outs[game.homeTeam] ?? [];
  const awayOuts = outs[game.awayTeam] ?? [];
  let vote = null;
  const undated: SlateRow["undated"] = [];
  try {
    const input = buildSportsInput(game, year, month, day, league, catalog, auto, outs, {}, "learned", false);
    for (const side of [input.home, input.away]) for (const person of side.people ?? []) if (!person.dob && person.name) undated.push({ team: side.name, name: person.name, role: person.role });
    vote = runVotes(input);
  } catch {
    vote = null;
  }
  const baselineRead = buildRead(game, vote, homeOuts, awayOuts, injuryFeed, baseline, memory, injuries ? { home: injuries[game.homeTeam] ?? [], away: injuries[game.awayTeam] ?? [] } : undefined);
  return {
    game,
    homeOuts,
    awayOuts,
    fingerprint: `${slateFingerprint(game, homeOuts, awayOuts)}|${JSON.stringify(baselineRead.cascade?.steps ?? [])}`,
    baseline: baselineRead,
    candidate: weightsSame ? baselineRead : buildRead(game, vote, homeOuts, awayOuts, injuryFeed, candidate, memory, injuries ? { home: injuries[game.homeTeam] ?? [], away: injuries[game.awayTeam] ?? [] } : undefined),
    undated,
  };
}

export default function SportsDesk() {
  return <Desk />;
}

function Desk() {
  const [location, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const today = useMemo(() => {
    const parts = centralDateParts();
    return iso(parts.year, parts.month, parts.day);
  }, []);
  const date = params.get("date") || today;
  const sport = SPORTS.find((item) => item.id === params.get("sport")) ?? SPORTS[0];
  const league = sport.leagues.includes(params.get("league") || "") ? params.get("league")! : sport.leagues[0];
  const gameId = params.get("game");
  const favoritesOnly = params.get("favorites") === "1";
  const [desk, setDesk] = useState<DeskState>(emptyDesk);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [games, setGames] = useState<ESPNGame[]>([]);
  const [livePeople, setLivePeople] = useState<Record<string, AutoMatchup>>({});
  const [positionInjuries, setPositionInjuries] = useState<Record<string, PositionInjury[]> | undefined>();
  const [outs, setOuts] = useState<Record<string, string[]>>({});
  const [injuryFeed, setInjuryFeed] = useState(false);
  const [injuriesSettled, setInjuriesSettled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<SlateRow[]>([]);
  const catalog = useSportsCatalog();
  const [seed, setSeed] = useState<LedgerRow[]>([]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let cancelled = false;
    setSeed([]);
    void loadPatternSeeds().then((seeds) => { if (!cancelled) setSeed(seeds.get(league)?.rows ?? []); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [league]);
  const ledger = useMemo(() => [...seed, ...(desk.ledger ?? [])], [seed, desk.ledger]);
  // The memory behind a pick only holds games dated before the slate, so a result never grades itself.
  const memory = useMemo(() => buildPatternMemory(ledger, league, date), [ledger, league, date]);
  const allPatterns = useMemo(() => buildPatternMemory(ledger, league), [ledger, league]);

  useEffect(() => {
    let cancelled = false;
    void loadDesk().then((saved) => {
      if (cancelled) return;
      setDesk(saved);
      setReady(true);
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void saveDesk(desk).then((saved) => {
      if (!cancelled) setSaveFailed(!saved);
    });
    return () => { cancelled = true; };
  }, [desk, ready]);

  useEffect(() => {
    let stopped = false;
    setLoading(true);
    setError("");
    setGames([]);
    setOuts({});
    setLivePeople({});
    setPositionInjuries(undefined);
    setInjuryFeed(false);
    setInjuriesSettled(false);
    const [year, month, day] = date.split("-").map(Number);
    fetchESPNGames(league, month, day, year)
      .then((slate) => {
        if (stopped) return;
        setGames(slate);
        setLoading(false);
      })
      .catch(() => {
        if (stopped) return;
        setError("This league's feed did not respond.");
        setLoading(false);
      });
    if (league === "NFL" || /Football/.test(league)) {
      const path = getLeagueInfo(league).espnPath;
      void espnFetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/injuries`).then(r => r.ok ? r.json() : null).then(data => { if (!stopped && data) setPositionInjuries(parsePositionInjuries(data)); }).catch(() => undefined);
    }
    fetchOuts(league)
      .then((rows) => {
        if (stopped) return;
        setOuts(rows);
        setInjuryFeed(true);
        setInjuriesSettled(true);
      })
      .catch(() => {
        if (stopped) return;
        setInjuryFeed(false);
        setInjuriesSettled(true);
      });
    return () => {
      stopped = true;
    };
  }, [league, date]);

  useEffect(() => {
    let cancelled = false;
    // Serial enrichment keeps the desk interactive. Feed birthdays still require user approval.
    void (async () => {
      for (const game of games) {
        if (cancelled) break;
        if (game.status !== "pre") continue;
        try {
          const auto = await fetchAutoMatchup(league, game.id, true, true);
          const cleanPerson = (p: NonNullable<AutoMatchup["home"]["starter"]>) => ({ ...p, dob: undefined });
          for (const side of ["home", "away"] as const) {
            if (auto[side].starter) auto[side].starter = cleanPerson(auto[side].starter!);
            if (auto[side].manager) auto[side].manager = cleanPerson(auto[side].manager!);
            if (auto[side].owner) auto[side].owner = cleanPerson(auto[side].owner!);
            auto[side].keyPlayers = auto[side].keyPlayers?.map(cleanPerson);
          }
          if (!cancelled) setLivePeople(current => ({ ...current, [game.id]: auto }));
        } catch { /* Retain the existing catalog reading on a feed outage. */ }
      }
    })();
    return () => { cancelled = true; };
  }, [games, league]);

  useEffect(() => {
    let cancelled = false;
    let idle = 0;
    let frame = 0;
    const [year, month, day] = date.split("-").map(Number);
    const weightsSame = sameWeights(desk.baseline.weights, desk.candidate.weights);
    const built: SlateRow[] = [];
    let index = 0;
    const pump = () => {
      if (cancelled) return;
      const start = performance.now();
      while (index < games.length && performance.now() - start < 8) {
        built.push(scoreGame(games[index], year, month, day, league, catalog, outs, injuryFeed, desk.baseline.weights, desk.candidate.weights, weightsSame, memory, livePeople[games[index].id], positionInjuries));
        index += 1;
      }
      if (!cancelled) startTransition(() => setRows(built.slice()));
      if (index < games.length) schedule();
    };
    const schedule = () => {
      if (typeof requestIdleCallback === "function") idle = requestIdleCallback(() => pump(), { timeout: 160 });
      else frame = requestAnimationFrame(pump);
    };
    if (!games.length) {
      setRows([]);
      return;
    }
    schedule();
    return () => {
      cancelled = true;
      if (idle) cancelIdleCallback(idle);
      cancelAnimationFrame(frame);
    };
  }, [games, outs, injuryFeed, catalog, date, league, desk.baseline.weights, desk.candidate.weights, memory, livePeople, positionInjuries]);

  useEffect(() => {
    if (!ready || loading || !injuriesSettled) return;
    setDesk((current) => reconcileDesk(current, league, date, rows));
  }, [ready, loading, injuriesSettled, league, date, rows]);

  // Teams, venues and people with no date on file go straight into the Sports Database as "Missing date".
  useEffect(() => {
    if (loading || !games.length || rows.length < games.length) return;
    const roles = new Set(["player", "pitcher", "quarterback", "goalie", "coach", "manager", "owner", "staff"]);
    ingestSportsFeed(games.flatMap((game) => [game.homeTeam, game.awayTeam].map((name) => ({
      name,
      competition: league,
      ...(name === game.homeTeam && !game.neutralSite && game.venue ? { stadium: game.venue } : {}),
      ...(name === game.homeTeam && !game.neutralSite && game.venueCity ? { city: game.venueCity } : {}),
      people: rows.flatMap((row) => row.undated).filter((person) => person.team === name && roles.has(person.role)).map((person) => ({ name: person.name, role: person.role as "player" })),
    }))));
  }, [loading, games, rows, league]);

  const go = useCallback((updates: Record<string, string | null>) => {
    const next = new URLSearchParams(typeof window === "undefined" ? search : window.location.search);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    const path = location.split("?")[0] || "/sports-prediction";
    setLocation(query ? `${path}?${query}` : path);
  }, [location, search, setLocation]);

  const snapshotFor = (id: string) => desk.calls.find((call) => call.id === snapshotId(league, id));
  const readFor = (id: string) => rows.find((row) => row.game.id === id);
  const openGame = useCallback((id: string) => go({ game: id, section: "board" }), [go]);
  const starTeam = useCallback((team: string) => {
    setDesk((current) => ({ ...current, favorites: current.favorites.includes(team) ? current.favorites.filter((item) => item !== team) : [...current.favorites, team] }));
  }, []);
  const needle = query.trim().toLowerCase();
  const visible = (loading ? [] : games)
    .filter((game) => !needle || `${game.homeTeam} ${game.awayTeam} ${game.homeAbbr} ${game.awayAbbr}`.toLowerCase().includes(needle))
    .filter((game) => !favoritesOnly || desk.favorites.includes(game.homeTeam) || desk.favorites.includes(game.awayTeam))
    .map((game) => ({ game, baseline: readFor(game.id)?.baseline }));
  const open = gameId ? readFor(gameId) : undefined;
  const selected = gameId ? games.find((game) => game.id === gameId) : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <SportsDepthSettings />
      <DailyRoutine date={date} />
      {saveFailed && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Browser storage is unavailable. New desk changes remain open here but won’t survive a reload; previous saves are untouched.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-56">
          <span className="sr-only">Search teams on this slate</span>
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search teams on this slate" className="h-12 w-full rounded-full border border-border bg-card pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden" />
        </label>
        <label className="flex h-12 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm text-muted-foreground">
          <CalendarDays size={16} className="text-primary" />
          <span className="sr-only">Slate date</span>
          <input aria-label="Slate date" type="date" value={date} onChange={(event) => go({ date: event.target.value, game: null })} className="bg-transparent text-sm text-foreground [color-scheme:dark] focus:outline-hidden" />
        </label>
        <button type="button" aria-pressed={favoritesOnly} onClick={() => go({ favorites: favoritesOnly ? null : "1" })} className={`flex h-12 items-center gap-2 rounded-full px-5 text-sm font-semibold ${favoritesOnly ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}><Star size={15} className={favoritesOnly ? "fill-current" : ""} />My teams</button>
      </div>
      <>
          <div className="chip-row" aria-label="Sport">
            {SPORTS.map((item) => (
              <button key={item.id} type="button" aria-pressed={sport.id === item.id} onClick={() => go({ sport: item.id, league: item.leagues[0], game: null })} className={`min-h-11 rounded-full px-5 text-sm font-semibold uppercase tracking-wide ${sport.id === item.id ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}>
                {item.label}
              </button>
            ))}
            {sport.leagues.length > 1 && (
              <select aria-label="League" value={league} onChange={(event) => go({ league: event.target.value, game: null })} className="min-h-11 rounded-full border border-border bg-card px-4 text-sm text-foreground">
                {sport.leagues.map((item) => <option key={item}>{item}</option>)}
              </select>
            )}
          </div>
          <div className="chip-row" aria-label="Desk view">
            <button type="button" aria-pressed={!params.get("view") || params.get("view") === "games"} onClick={() => go({ view: null, game: null })} className="min-h-11 rounded-full border border-border px-5 text-sm font-semibold">Daily picks</button>
            <button type="button" aria-pressed={params.get("view") === "props"} onClick={() => go({ view: "props", game: null })} className="min-h-11 rounded-full border border-primary px-5 text-sm font-semibold text-primary">Player props</button>
            <button type="button" aria-pressed={params.get("view") === "futures"} onClick={() => go({ view: "futures", game: null })} className="min-h-11 rounded-full border border-primary px-5 text-sm font-semibold text-primary">Championship futures</button>
          </div>
          <div className="chip-row">
            {Array.from({ length: 7 }, (_, index) => {
              const day = shift(today, index);
              const label = index === 0 ? "Today" : kick(`${day}T17:00:00Z`).split(",")[0];
              return (
                <button key={day} type="button" aria-pressed={date === day} onClick={() => go({ date: day, game: null })} className={`min-h-10 shrink-0 rounded-full px-4 text-xs font-semibold ${date === day ? "border border-primary text-primary" : "border border-border text-muted-foreground"}`}>
                  {label}
                </button>
              );
            })}
          </div>
          {gameId && !open ? <p className="rounded-xl border border-border bg-card px-4 py-8 text-sm text-muted-foreground">{selected ? `Reading ${selected.awayTeam} at ${selected.homeTeam}.` : loading ? "Loading this slate." : "That game is not on this slate."}</p> : null}
          {params.get("view") === "props" ? <PlayerPropsBoard selectedDate={date} sportId={sport.id} sports={SPORTS.map(s => ({ ...s, description: `${s.label} player reads`, count: 0, loading: false, partial: false, failed: false }))} onBack={() => go({ view: null, game: null })} onSportChange={id => go({ sport: id, league: SPORTS.find(s => s.id === id)?.leagues[0] ?? null, game: null })} onDateChange={value => go({ date: value, game: null })} onRefresh={() => {}} refreshing={false} /> : params.get("view") === "futures" ? <SportsFutures catalog={catalog} league={league} /> : open ? (
            <Matchup
              row={open}
              desk={desk}
              snapshot={snapshotFor(open.game.id)}
              onBack={() => go({ game: null })}
              onStar={(team) => setDesk((current) => ({ ...current, favorites: current.favorites.includes(team) ? current.favorites.filter((item) => item !== team) : [...current.favorites, team] }))}
              onSave={(note) => setDesk((current) => ({ ...current, calls: current.calls.map((call) => call.id === snapshotId(league, open.game.id) ? { ...call, note, saved: true } : call) }))}
              catalog={catalog}
            />
          ) : (
            <Board loading={loading} error={error} date={date} today={today} league={league} rows={visible} favorites={desk.favorites} calls={desk.calls} patterns={allPatterns} snapshotFor={snapshotFor} onOpen={openGame} onStar={starTeam} />
          )}
        </>
    </div>
  );
}

function Gauge({ value, size = 132 }: { value: number; size?: number }) {
  const radius = 52;
  const length = 2 * Math.PI * radius;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${value}% confidence`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="7" className="stroke-border" />
        <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-primary" strokeDasharray={length} strokeDashoffset={length * (1 - Math.max(0, Math.min(100, value)) / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-display text-3xl font-bold tabular-nums text-foreground">{Math.round(value)}%</p>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">Confidence</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="font-display text-2xl font-bold tabular-nums text-primary sm:text-3xl">{value}</p>
      <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
    </div>
  );
}

function Board({ loading, error, date, today, league, rows, favorites, calls, patterns, snapshotFor, onOpen, onStar }: { loading: boolean; error: string; date: string; today: string; league: string; rows: { game: ESPNGame; baseline?: DeskRead }[]; favorites: string[]; calls: DeskState["calls"]; patterns: PatternMemory; snapshotFor: (id: string) => ReturnType<DeskState["calls"]["find"]>; onOpen: (id: string) => void; onStar: (team: string) => void }) {
  const reads = rows.map((row) => ({ game: row.game, read: snapshotFor(row.game.id)?.baseline.read ?? row.baseline })).filter((row): row is { game: ESPNGame; read: DeskRead } => Boolean(row.read));
  const ranked = [...reads].sort((a, b) => (b.read.sim?.confidence ?? 0) - (a.read.sim?.confidence ?? 0));
  const upcoming = ranked.filter((row) => row.game.status === "pre");
  const featured = upcoming[0] ?? ranked[0];
  const live = rows.filter((row) => row.game.status === "in" || row.game.status === "post");
  const graded = calls.filter((call) => call.league === league && call.result).map((call) => call.result!.markets.find((market) => market.market === "moneyline")?.baseline).filter((mark) => mark === "hit" || mark === "miss");
  const hits = graded.filter((mark) => mark === "hit").length;
  const strong = [...patterns.stats.values()].filter((stat) => stat.status === "Lock" || stat.status === "Fade").sort((a, b) => Math.abs(b.shrunk - 0.5) - Math.abs(a.shrunk - 0.5) || b.n - a.n);
  const tiers = [...patterns.tiers.entries()].filter(([, tier]) => tier.n > 0);
  return (
    <section className="space-y-5" aria-label={`${league} board`}>
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card">
        <img src={heroImage.url} alt="" width={1600} height={900} fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover object-right opacity-70" />
        <div className="absolute inset-0 bg-linear-to-r from-background via-background/85 to-transparent" />
        <div className="relative space-y-5 px-5 py-8 sm:px-8 sm:py-10 lg:max-w-[60%]">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">{league} · {date === today ? "Today" : date}</p>
          <h1 className="font-display text-4xl font-bold leading-[1.05] text-foreground sm:text-5xl">Every game.<br /><span className="text-primary">One clear winner.</span></h1>
          <p className="max-w-md text-sm text-muted-foreground">The ordered read names a side for every matchup, then runs it 1,000,000 times. The displayed percentage is model simulation share, not a verified chance of winning.</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 sm:grid-cols-4">
            <Stat label="Games on slate" value={loading ? "—" : String(rows.length)} />
            <Stat label="Picks graded" value={String(graded.length)} />
            <Stat label="Hit rate" value={graded.length ? `${Math.round((hits / graded.length) * 100)}%` : "—"} />
            <Stat label="Patterns tracked" value={String(patterns.stats.size)} />
          </div>
        </div>
      </div>

      <details className="rounded-2xl border border-border bg-card p-5">
        <summary className="cursor-pointer text-sm font-semibold">Your code list · {REPORTED_CODES.length} codes</summary>
        <p className="mt-3 text-xs text-muted-foreground">These are the counts from your update file (2026 NFL, weeks 1–11). They show on a game when they apply. They are small samples and do not change the pick or the measured hit rate.</p>
        {[9, 8, 7, 6, 5, 4, 3, 2, 1].map(tier => (
          <details key={tier} className="mt-3 border-t border-border pt-3">
            <summary className="cursor-pointer text-sm font-semibold">Tier {tier} · {REPORTED_TIER_NAMES[tier]} · {REPORTED_CODES.filter(code => code.tier === tier).length}</summary>
            <ul className="mt-2 space-y-1.5">{REPORTED_CODES.filter(code => code.tier === tier).map(code => <li key={code.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"><span className="min-w-0">#{code.id} {code.label}</span><span className="shrink-0 text-primary">{code.wins}/{code.n} · {Math.round(100 * code.wins / code.n)}%</span></li>)}</ul>
          </details>
        ))}
        <details className="mt-3 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-semibold">Colors, totals and kickoff windows · {REPORTED_EXTRA_CODES.length}</summary>
          <ul className="mt-2 space-y-1.5">{REPORTED_EXTRA_CODES.map(code => <li key={code.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"><span className="min-w-0">{code.label} · {code.kind}</span><span className="shrink-0 text-primary">{code.wins}/{code.n} · {Math.round(100 * code.wins / code.n)}%</span></li>)}</ul>
        </details>
        <details className="mt-3 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-semibold">Seen on one day · {OBSERVED_DAY_CODES.length}</summary>
          <p className="mt-2 text-xs text-muted-foreground">Noticed after the games on one date. No record yet, so no percentage. Jersey and lucky-number day matches break ties only.</p>
          <ul className="mt-2 space-y-1.5">{OBSERVED_DAY_CODES.map(code => <li key={code.label} className="text-sm"><span className="font-semibold">{code.label}</span><span className="text-muted-foreground"> — {code.example}</span></li>)}</ul>
        </details>
      </details>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="sr-only">Loading this slate.</p> : null}
      {loading ? <div className="grid gap-4 lg:grid-cols-2" aria-hidden="true">{[0, 1, 2, 3].map((item) => <div key={item} className="h-44 rounded-3xl border border-border bg-card" />)}</div> : null}
      {!loading && !rows.length ? <p className="rounded-3xl border border-border bg-card px-5 py-10 text-sm text-muted-foreground">No {league} games on this date{favorites.length ? " for this view" : ""}.</p> : null}

      {!loading && featured ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <button type="button" onClick={() => onOpen(featured.game.id)} className="group overflow-hidden rounded-3xl border border-primary/50 bg-card text-left transition-colors hover:border-primary">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Featured prediction</p>
              <p className="truncate text-xs text-muted-foreground">{kick(featured.game.startTime)}</p>
            </div>
            <div className="grid items-center gap-5 px-5 py-6 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0 space-y-4">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <TeamMark name={featured.game.awayTeam} abbr={featured.game.awayAbbr} logo={featured.game.awayLogo} />
                  <p className="text-xs font-bold text-muted-foreground">AT</p>
                  <TeamMark name={featured.game.homeTeam} abbr={featured.game.homeAbbr} logo={featured.game.homeLogo} />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Expected to win</p>
                  <p className="truncate font-display text-3xl font-bold text-foreground">{featured.read.pickName}</p>
                  {featured.read.cascade ? <p className="mt-1 text-xs text-primary">Decided by: {featured.read.cascade.deciderLabel}</p> : null}
                </div>
              </div>
              {featured.read.sim ? <div className="justify-self-center"><Gauge value={featured.read.sim.confidence} /></div> : null}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border bg-primary/10 px-5 py-3 text-xs">
              <span className="text-muted-foreground">{featured.read.sim ? `${featured.read.sim.iterations.toLocaleString("en-US")} runs` : "Read saved before simulations"}</span>
              <span className="flex items-center gap-1 font-semibold text-primary">Full read <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" /></span>
            </div>
          </button>
          <div className="rounded-3xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Live scores</p>
              <p className="text-xs text-muted-foreground">{live.length} started</p>
            </div>
            {live.length ? (
              <ul className="divide-y divide-border">
                {live.slice(0, 5).map(({ game }) => (
                  <li key={game.id}>
                    <button type="button" onClick={() => onOpen(game.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-left hover:bg-primary/5">
                      <div className="min-w-0 space-y-1 text-sm">
                        <p className="flex justify-between gap-3"><span className="truncate font-semibold">{game.awayAbbr || game.awayTeam}</span><span className="font-display font-bold tabular-nums">{game.awayScore}</span></p>
                        <p className="flex justify-between gap-3"><span className="truncate font-semibold">{game.homeAbbr || game.homeTeam}</span><span className="font-display font-bold tabular-nums">{game.homeScore}</span></p>
                      </div>
                      <span className={`flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase ${game.status === "in" ? "text-primary" : "text-muted-foreground"}`}>{game.status === "in" ? <span className="live-pip" aria-hidden="true" /> : null}{game.status === "in" ? "Live" : "Final"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 py-8 text-sm text-muted-foreground">No game on this slate has started yet.</p>}
          </div>
        </div>
      ) : null}
      {!loading && rows.length && !featured ? <p className="rounded-3xl border border-border bg-card px-5 py-6 text-sm text-muted-foreground">Reading the slate.</p> : null}

      {!loading && rows.length ? (
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Top predictions</h2>
            <p className="text-xs text-muted-foreground">Highest confidence first</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {[...rows].sort((a, b) => ((snapshotFor(b.game.id)?.baseline.read ?? b.baseline)?.sim?.confidence ?? 0) - ((snapshotFor(a.game.id)?.baseline.read ?? a.baseline)?.sim?.confidence ?? 0)).map((row) => {
              const saved = snapshotFor(row.game.id);
              return (
                <GameCard
                  key={row.game.id}
                  game={row.game}
                  read={saved?.baseline.read ?? row.baseline}
                  locked={saved ? new Date(saved.capturedAt).toLocaleString() : ""}
                  scoreline={saved?.result ? `${saved.result.awayScore}–${saved.result.homeScore}` : ""}
                  awayOn={favorites.includes(row.game.awayTeam)}
                  homeOn={favorites.includes(row.game.homeTeam)}
                  onOpen={onOpen}
                  onStar={onStar}
                />
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="rounded-3xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Pattern memory · {league}</p>
            <p className="text-xs text-muted-foreground">{patterns.games} finished games</p>
          </div>
          {strong.length ? (
            <ul className="divide-y divide-border">
              {strong.slice(0, 8).map((stat) => (
                <li key={stat.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-sm">
                  <span className="min-w-0 truncate text-foreground">{patternLabel(stat.code)}</span>
                  <span className="flex shrink-0 items-center gap-3"><span className="tabular-nums text-muted-foreground">{stat.wins}/{stat.n}</span><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${stat.status === "Lock" ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground"}`}>{stat.status}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="px-5 py-8 text-sm text-muted-foreground">{patterns.games ? "No code has enough finished games to be called a lock or a fade yet." : "Patterns build as games on this board finish. Nothing is on file for this league yet."}</p>}
          {tiers.length ? (
            <div className="border-t border-border px-5 py-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">How each deciding tier has held</p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                {tiers.map(([tier, value]) => <li key={tier} className="flex justify-between gap-3"><span className="truncate text-muted-foreground">{TIER_LABEL[tier as CascadeTier] ?? tier}</span><span className="tabular-nums text-foreground">{value.wins}/{value.n}</span></li>)}
              </ul>
            </div>
          ) : null}
        </div>
        <Link href="/sports-database" className="group relative block min-h-56 overflow-hidden rounded-3xl border border-border bg-card">
          <img src={stadiumImage.url} alt="" width={1200} height={800} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-60 transition-opacity group-hover:opacity-75" />
          <div className="absolute inset-0 bg-linear-to-t from-background via-background/70 to-transparent" />
          <div className="relative flex h-full min-h-56 flex-col justify-end gap-2 p-5">
            <span className="grid h-10 w-10 place-items-center rounded-full border border-primary/60 text-primary"><Database size={17} /></span>
            <p className="font-display text-2xl font-bold text-foreground">Sports Database</p>
            <p className="text-sm text-muted-foreground">Teams and people with no date on file land in Missing date automatically. Back everything up in one file.</p>
            <span className="flex items-center gap-1 text-sm font-semibold text-primary">Open the database <ChevronRight size={15} /></span>
          </div>
        </Link>
      </div>
    </section>
  );
}

function CallLines({ read, play, large, scoreline }: { read: DeskRead; play: { selection: string }; large?: boolean; scoreline?: string }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-primary">Expected to win</p>
        <p className={`font-display font-bold ${large ? "text-2xl" : "text-lg"}`}>{read.pickName}</p>
      </div>
      {read.sim ? (
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Confidence</p>
            <p className={`font-display font-bold tabular-nums text-primary ${large ? "text-2xl" : "text-lg"}`}>{read.sim.confidence}%</p>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-primary" style={{ width: `${read.sim.confidence}%` }} /></div>
          <p className="mt-1 text-xs text-muted-foreground">{read.sim.iterations.toLocaleString("en-US")} runs{read.cascade ? ` · ${read.cascade.deciderLabel}` : ""}</p>
        </div>
      ) : (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Read</p>
          <p className={`font-semibold text-foreground ${large ? "text-lg" : "text-sm"}`}>{play.selection}</p>
        </div>
      )}
      {read.avoid ? <p className="text-sm font-semibold text-muted-foreground">Avoid this play. Too close to call. Leaned to win: {read.pickName}.</p> : null}
      {read.lean ? <p className="text-xs font-semibold text-primary">{read.lean}</p> : null}
      {scoreline ? <p className="text-xs text-muted-foreground">Saved {scoreline}</p> : null}
    </div>
  );
}

function gradeClass(grade: string) {
  if (grade === "Strong") return "bg-primary text-primary-foreground";
  if (grade === "Play") return "bg-foreground text-background";
  if (grade === "Lean") return "border border-primary/50 text-primary";
  return "border border-border text-muted-foreground";
}

function TeamMark({ name, abbr, logo }: { name: string; abbr: string; logo?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      {logo ? <img src={logo} alt="" width={56} height={56} decoding="async" className="h-14 w-14 object-contain" /> : <span className="grid h-14 w-14 place-items-center rounded-xl bg-muted text-sm font-bold">{(abbr || name).slice(0, 3)}</span>}
      <p className="max-w-full truncate font-display text-lg font-bold">{abbr || name}</p>
    </div>
  );
}

function SideLine({ name, abbr, record, score, logo }: { name: string; abbr: string; record: string; score: string; logo?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {logo ? <img src={logo} alt="" width={36} height={36} decoding="async" className="h-9 w-9 shrink-0 object-contain outline outline-1 -outline-offset-1 outline-foreground/10" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold">{abbr.slice(0, 3)}</span>}
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-base font-bold">{abbr || name}</p>
        <p className="truncate text-xs text-muted-foreground">{record || "Record not posted"}</p>
      </div>
      {score ? <p className="font-display text-xl font-bold tabular-nums">{score}</p> : null}
    </div>
  );
}

const GameCard = memo(function GameCard({ game, read, locked, scoreline, awayOn, homeOn, onOpen, onStar }: { game: ESPNGame; read?: DeskRead; locked: string; scoreline: string; awayOn: boolean; homeOn: boolean; onOpen: (id: string) => void; onStar: (team: string) => void }) {
  const play = read ? bestPlay(read) : null;
  const status = game.status === "post" ? "Final" : game.status === "in" ? "Live" : "Scheduled";
  const live = game.status === "post" || game.status === "in";
  const hot = play?.grade === "Strong" || play?.grade === "Play";
  return (
    <article className={`overflow-hidden rounded-2xl border bg-card ${play?.grade === "Strong" ? "border-primary/60" : "border-border"}`}>
      <div className="flex items-stretch">
        <button type="button" onClick={() => onOpen(game.id)} className="min-w-0 flex-1 text-left">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
            <p className="flex min-w-0 items-center gap-2 truncate text-xs font-semibold text-muted-foreground">
              {game.status === "in" ? <span className="live-pip" aria-hidden="true" /> : null}
              {status} · {kick(game.startTime)}
            </p>
            {play ? <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold uppercase ${read?.avoid ? gradeClass("Pass") : gradeClass(play.grade)}`}>{read?.avoid ? "Avoid" : `${play.grade} · ${marketLabel(play.market)}`}</span> : <span className="text-xs text-muted-foreground">Reading</span>}
          </div>
          <div className="space-y-2 px-4 py-3">
            <SideLine name={game.awayTeam} abbr={game.awayAbbr} record={game.awayRecord} score={live ? game.awayScore : ""} logo={game.awayLogo} />
            <SideLine name={game.homeTeam} abbr={game.homeAbbr} record={game.homeRecord} score={live ? game.homeScore : ""} logo={game.homeLogo} />
          </div>
          <div className={`border-t border-border px-4 py-3 ${hot && !read?.avoid ? "bg-primary/10" : ""}`}>
            {read && play ? <CallLines read={read} play={play} scoreline={scoreline} /> : <p className="text-sm text-muted-foreground">{locked ? `Locked ${locked}` : "Reading this matchup"}</p>}
          </div>
        </button>
        <div className="flex flex-col justify-center gap-1 border-l border-border px-2">
          <StarButton on={awayOn} label={game.awayTeam} onClick={() => onStar(game.awayTeam)} />
          <StarButton on={homeOn} label={game.homeTeam} onClick={() => onStar(game.homeTeam)} />
        </div>
      </div>
    </article>
  );
});

function StarButton({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" aria-label={`${on ? "Unfavorite" : "Favorite"} ${label}`} aria-pressed={on} onClick={onClick} className={`grid h-11 w-11 place-items-center rounded-lg border ${on ? "border-primary text-primary" : "border-border text-muted-foreground"}`}><Star size={16} className={on ? "fill-current" : ""} /></button>;
}

function Matchup({ row, desk, snapshot, onBack, onStar, onSave, catalog }: { row: { game: ESPNGame; baseline: DeskRead; homeOuts: string[]; awayOuts: string[]; fingerprint: string }; desk: DeskState; snapshot: ReturnType<DeskState["calls"]["find"]>; onBack: () => void; onStar: (team: string) => void; onSave: (note: string) => void; catalog: ReturnType<typeof useSportsCatalog> }) {
  const read = snapshot?.baseline.read ?? row.baseline;
  const play = bestPlay(read);
  const drifted = Boolean(snapshot && snapshot.fingerprint !== row.fingerprint && row.game.status !== "pre");
  const [note, setNote] = useState(snapshot?.note ?? "");
  useEffect(() => setNote(snapshot?.note ?? ""), [snapshot?.note, snapshot?.id]);
  const [starters, setStarters] = useState<MatchupStarters | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStarters(null);
    const cfg = getLeagueInfo(row.game.league);
    const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/${cfg.espnPath}/summary?event=${encodeURIComponent(row.game.id)}`;
    Promise.all([
      espnFetch(summaryUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      row.game.league === "NHL"
        ? fetchRotoWireGoaliesForEvent({ gameDate: row.game.startTime, statusState: row.game.status, awayAbbr: row.game.awayAbbr, homeAbbr: row.game.homeAbbr }).catch(() => null)
        : Promise.resolve(null),
    ]).then(([summary, goalies]) => {
      if (cancelled) return;
      setStarters(parseConfirmedStarters(summary, row.game.league, row.game.homeTeamId, row.game.awayTeamId, goalies));
    });
    return () => { cancelled = true; };
  }, [row.game.id, row.game.league, row.game.startTime, row.game.status, row.game.homeTeamId, row.game.awayTeamId, row.game.homeAbbr, row.game.awayAbbr]);

  const start = row.game.startTime ? new Date(row.game.startTime) : new Date();
  const gameDate = centralDateParts(start);
  const year = gameDate.year;
  const month = gameDate.month;
  const day = gameDate.day;
  const kickoffHour = start.getHours();
  const awayMeta = getTeamMeta(row.game.awayTeam);
  const homeMeta = getTeamMeta(row.game.homeTeam);
  const tri = (d?: readonly number[]) => (d ? [d[0], d[1], d[2]] as [number, number, number] : undefined);
  const input = buildSportsInput(row.game, year, month, day, row.game.league, catalog, null, {}, {}, "learned", false);
  const voteResult = useMemo(() => {
    try { return runVotes(input); } catch { return { votes: [], home: read.pick === "home" ? 1 : 0, away: read.pick === "away" ? 1 : 0 }; }
  }, [input, read.pick]);
  const peopleOf = (side: "home" | "away") => (input[side].people ?? []).map(p => ({
    kind: "player" as const, side, name: p.name, role: p.role, date: parseDob(p.dob), jersey: p.jersey,
  }));
  const fullDecode = computeFullDecode([
    { kind: "team", side: "away", name: row.game.awayTeam, date: tri(awayMeta?.founded) },
    ...peopleOf("away"),
    { kind: "team", side: "home", name: row.game.homeTeam, date: tri(homeMeta?.founded) },
    ...peopleOf("home"),
    { kind: "city", side: "venue", name: homeMeta?.city ?? row.game.venueCity ?? "Host city", date: tri(homeMeta?.cityFounded) },
    { kind: "stadium", side: "venue", name: row.game.venue ?? homeMeta?.stadium ?? "Stadium", date: tri(homeMeta?.stadiumOpened) },
  ], [year, month, day], kickoffHour, {}, row.game.startTime);

  return (
    <article className="space-y-4">
      <button type="button" onClick={onBack} className="min-h-11 text-sm font-semibold text-primary">Back to {row.game.league} board</button>
      {snapshot?.updatedBecause ? <p className="flex items-start gap-2 rounded-xl border border-primary/40 bg-card px-4 py-3 text-sm text-foreground"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-primary" />{snapshot.updatedBecause}</p> : null}
      {drifted ? <p className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-card px-4 py-3 text-sm text-foreground"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-destructive" />The lineup or start time changed after this read was locked. The saved call is not rewritten.</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <TeamCard name={row.game.awayTeam} abbr={row.game.awayAbbr} record={row.game.awayRecord} score={row.game.status === "in" || row.game.status === "post" ? row.game.awayScore : ""} logo={row.game.awayLogo} leaders={row.game.awayLeaders ?? []} outs={row.awayOuts} starter={starters?.away} favorite={desk.favorites.includes(row.game.awayTeam)} onStar={() => onStar(row.game.awayTeam)} />
        <TeamCard name={row.game.homeTeam} abbr={row.game.homeAbbr} record={row.game.homeRecord} score={row.game.status === "in" || row.game.status === "post" ? row.game.homeScore : ""} logo={row.game.homeLogo} leaders={row.game.homeLeaders ?? []} outs={row.homeOuts} starter={starters?.home} favorite={desk.favorites.includes(row.game.homeTeam)} onStar={() => onStar(row.game.homeTeam)} />
      </div>
      <div className="grid gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground sm:grid-cols-3">
        <p className="flex items-center gap-2"><CalendarDays size={15} className="text-primary" />{kick(row.game.startTime)}</p>
        <p className="flex items-center gap-2"><MapPin size={15} className="text-primary" />{[row.game.venue, row.game.venueCity].filter(Boolean).join(", ") || "Venue not posted"}</p>
        <p className="flex items-center gap-2"><Clock size={15} className="text-primary" />{snapshot ? `Read locked ${new Date(snapshot.capturedAt).toLocaleString()}` : "Waiting to lock a pregame read"}</p>
      </div>
      <div className={`rounded-2xl border px-4 py-4 ${read.avoid ? "border-border bg-card" : "border-primary/40 bg-primary/10"}`}>
        <CallLines read={read} play={play} large />
      </div>
      {read.cascade && read.sim ? (
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="grid items-center gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
            <div className="justify-self-center"><Gauge value={read.sim.confidence} /></div>
            <div className="min-w-0 space-y-2">
              <h3 className="font-display text-lg font-bold">{read.sim.iterations.toLocaleString("en-US")} simulations</h3>
              <p className="text-sm text-muted-foreground">{row.game.homeTeam} won {read.sim.homeWinPct}% · {row.game.awayTeam} won {read.sim.awayWinPct}%. Each run plays the same ordered read as the pick, so the simulated winner and the pick are always the same team.</p>
              <p className="text-xs text-muted-foreground">Confidence comes from the read only. Betting lines and prices are not part of it.</p>
            </div>
          </div>
          <ol className="mt-4 space-y-2 border-t border-border pt-4">
            {read.cascade.steps.map((step, index) => (
              <li key={`${step.tier}-${index}`} className={`rounded-xl border px-3 py-2 ${step.tier === read.cascade!.decider ? "border-primary/60 bg-primary/10" : "border-border"}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm font-semibold">{step.label}</p>
                  <span className={`shrink-0 text-xs font-bold uppercase ${step.side ? "text-primary" : "text-muted-foreground"}`}>{step.tier === read.cascade!.decider ? "Decides · " : ""}{step.side ? (step.side === "home" ? row.game.homeAbbr || "Home" : row.game.awayAbbr || "Away") : "Even"}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{step.detail}</p>
              </li>
            ))}
          </ol>
          {read.cascade.reported && (read.cascade.reported.home.length || read.cascade.reported.away.length) ? (
            <div className="mt-4 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Codes from your list on this game</h3>
              <p className="mt-1 text-xs text-muted-foreground">Your reported counts. Shown for reference; they do not move the pick.</p>
              {(["away", "home"] as const).map(side => read.cascade!.reported![side].length ? (
                <div key={side} className="mt-2">
                  <p className="text-xs font-bold uppercase text-primary">{side === "home" ? row.game.homeTeam : row.game.awayTeam}</p>
                  <ul className="mt-1 space-y-1 text-xs text-muted-foreground">{read.cascade!.reported![side].map(line => <li key={line}>{line}</li>)}</ul>
                </div>
              ) : null)}
            </div>
          ) : null}
        </section>
      ) : null}
      <section className="grid gap-3">
        {read.markets.filter((market) => market.grade !== "Pass").map((market) => {
          const ticket = market.grade === "Strong" || market.grade === "Play";
          return (
          <div key={market.market} className={`rounded-2xl border bg-card p-4 ${ticket ? "border-primary/50" : "border-border"}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase text-muted-foreground">{market.featured ? "Safest play · " : ""}{market.market}</p>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${read.avoid && market.featured ? gradeClass("Pass") : gradeClass(market.grade)}`}>{read.avoid && market.featured ? "Avoid" : market.grade}</span>
            </div>
            <h3 className="mt-2 font-display text-lg font-bold">{market.selection}</h3>
            {market.market !== "moneyline" ? <p className="mt-0.5 text-xs font-semibold text-primary">Predicted winner: {read.pickName}</p> : null}
            <p className="mt-1 text-sm text-muted-foreground">{market.range}</p>
            <p className="mt-3 text-xs font-semibold text-foreground">Supports</p>
            <ul className="mt-1 space-y-1 text-xs text-muted-foreground">{market.supports.map((item) => <li key={item}>{item}</li>)}</ul>
            <p className="mt-3 text-xs font-semibold text-foreground">Could be wrong</p>
            <ul className="mt-1 space-y-1 text-xs text-muted-foreground">{market.risks.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          );
        })}
      </section>
      <section className="grid gap-3 lg:grid-cols-2">
        <FactorList title="Sports evidence" factors={read.factors.filter((factor) => factor.family === "sports")} />
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-display text-lg font-bold">Full Decode</h3>
          <FullDecode
            title={`${row.game.awayTeam} @ ${row.game.homeTeam}`}
            data={fullDecode}
            homeName={row.game.homeTeam}
            awayName={row.game.awayTeam}
            verdict={read.pickName || "Unresolved"}
            editable={false}
            part="all"
          />
        </div>
      </section>
      <form className="space-y-2 rounded-xl border border-border bg-card p-4" onSubmit={(event) => { event.preventDefault(); onSave(note); }}>
        <label className="text-sm font-semibold" htmlFor="game-note">Note on this game</label>
        <textarea id="game-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" placeholder="What you want to remember about this read" />
        <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Save game</button>
        {snapshot?.saved ? <p className="text-xs text-muted-foreground">Saved on this device.</p> : null}
      </form>
    </article>
  );
}

function TeamCard({ name, abbr, record, score, logo, leaders, outs, starter, favorite, onStar }: { name: string; abbr: string; record: string; score: string; logo?: string; leaders: string[]; outs: string[]; starter?: StarterSummary; favorite: boolean; onStar: () => void }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {logo ? <img src={logo} alt="" width={40} height={40} decoding="async" className="h-10 w-10 object-contain" /> : null}
          <div>
            <h2 className="font-display text-xl font-bold">{name}</h2>
            <p className="text-xs text-muted-foreground">{abbr} · {record || "Record not posted"}{score ? ` · ${score}` : ""}</p>
          </div>
        </div>
        <StarButton on={favorite} label={name} onClick={onStar} />
      </div>
      <p className="mt-3 text-xs font-semibold text-foreground">Listed players <span className="font-normal text-muted-foreground">· unconfirmed starters</span></p>
      <p className="mt-1 text-sm text-muted-foreground">{leaders.length ? leaders.join(", ") : "No probable players on this feed."}</p>
      {starter ? (
        <>
          <p className="mt-3 text-xs font-semibold text-foreground">
            {starter.role} <span className={`font-normal ${starter.status === "confirmed" ? "text-primary" : "text-muted-foreground"}`}>· {starter.status} ({starter.source})</span>
          </p>
          <p className="mt-1 text-sm text-foreground">{starter.name || "Not yet posted"}</p>
          {starter.lineup?.length ? <p className="mt-1 text-xs text-muted-foreground">Starting XI: {starter.lineup.join(", ")}</p> : null}
        </>
      ) : null}
      <p className="mt-3 text-xs font-semibold text-foreground">Injury report <span className="font-normal text-muted-foreground">· provider list, not a confirmed inactive tag</span></p>
      <p className="mt-1 text-sm text-muted-foreground">{outs.length ? outs.join(", ") : "No outs or doubtful players listed."}</p>
    </div>
  );
}

function statusLabel(status: DeskRead["factors"][number]["status"]) {
  if (status === "missing") return "not scored";
  if (status === "pattern") return "pattern";
  if (status === "unconfirmed") return "unconfirmed";
  return "confirmed";
}

function FactorList({ title, factors }: { title: string; factors: DeskRead["factors"] }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <ul className="mt-3 space-y-3">
        {factors.map((factor) => (
          <li key={factor.key} className="border-t border-border pt-3 first:border-0 first:pt-0">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">{factor.label}</p>
              <span className={`text-xs font-semibold ${factor.status === "missing" ? "text-destructive" : factor.status === "unconfirmed" || factor.status === "pattern" ? "text-primary" : "text-muted-foreground"}`}>{statusLabel(factor.status)}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{factor.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
