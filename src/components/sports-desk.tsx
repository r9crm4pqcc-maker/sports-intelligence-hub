import { memo, startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, MapPin, Star, Clock } from "lucide-react";
import { useLocation, useSearch } from "@/lib/wouter";
import { fetchESPNGames, fetchOuts, type ESPNGame } from "@/lib/espn";
import { buildSportsInput } from "@/lib/sports-matchup";
import { runVotes } from "@/lib/vote-decode";
import { useSportsCatalog } from "@/lib/sports-catalog";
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
import { MonteCarloPanel, SimulationProbabilities } from "./monte-carlo-panel";
import { simulateMatchup } from "@/lib/monte-carlo-queue";
import { fetchSimulationEvidence } from "@/lib/sports-simulation-data";
import { combinedSimulationRead } from "@/lib/simulation-read";
import { getLearnedPeopleForTeam, normalizeSportsName } from "@/lib/sports-catalog";
import type { VoteInput, VoteResult } from "@/lib/vote-decode";
import { Button } from "@/components/ui/button";
import { type StarterSummary } from "@/lib/espn-lineups";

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
  input: VoteInput;
  vote: VoteResult | null;
  simulationError?: string;
};

function scoreGame(game: ESPNGame, year: number, month: number, day: number, league: string, catalog: ReturnType<typeof useSportsCatalog>, outs: Record<string, string[]>, injuryFeed: boolean, baseline: Weights, candidate: Weights, weightsSame: boolean): SlateRow {
  const homeOuts = outs[game.homeTeam] ?? [];
  const awayOuts = outs[game.awayTeam] ?? [];
  const input = buildSportsInput(game, year, month, day, league, catalog, null, outs, {}, "learned", false);
  let vote = null;
  try {
    vote = runVotes(input);
  } catch {
    vote = null;
  }
  const baselineRead = buildRead(game, vote, homeOuts, awayOuts, injuryFeed, baseline);
  return {
    game, input, vote,
    homeOuts,
    awayOuts,
    fingerprint: slateFingerprint(game, homeOuts, awayOuts),
    baseline: baselineRead,
    candidate: weightsSame ? baselineRead : buildRead(game, vote, homeOuts, awayOuts, injuryFeed, candidate),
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
  const selectedLeague = params.get("league");
  const league = selectedLeague && sport.leagues.includes(selectedLeague) ? selectedLeague : sport.leagues[0];
  const gameId = params.get("game");
  const favoritesOnly = params.get("favorites") === "1";
  const [desk, setDesk] = useState<DeskState>(emptyDesk);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [games, setGames] = useState<ESPNGame[]>([]);
  const [outs, setOuts] = useState<Record<string, string[]>>({});
  const [injuryFeed, setInjuryFeed] = useState(false);
  const [injuriesSettled, setInjuriesSettled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<SlateRow[]>([]);
  const catalog = useSportsCatalog();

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
        built.push(scoreGame(games[index], year, month, day, league, catalog, outs, injuryFeed, desk.baseline.weights, desk.candidate.weights, weightsSame));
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
  }, [games, outs, injuryFeed, catalog, date, league, desk.baseline.weights, desk.candidate.weights]);

  const simulationRevision = rows.map(row => `${row.game.id}:${row.fingerprint}`).join("|");
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      for (const row of rows) {
        if (cancelled) return;
        if (row.baseline.simulation || row.simulationError) continue;
        try {
          const evidence = await fetchSimulationEvidence(row.game);
          if (cancelled) return;
          const input: VoteInput = { ...row.input, home: { ...row.input.home }, away: { ...row.input.away } };
          for (const side of ["home", "away"] as const) {
            const starter = evidence.starters[side];
            const lineup = [...(starter.lineup ?? []), ...(starter.name ? [starter.name] : [])];
            if (!lineup.length) continue;
            const people = getLearnedPeopleForTeam(input[side].name, catalog);
            const existing = (input[side].people ?? []).filter(person => !/^(quarterback|pitcher|goalie|goalkeeper|player)$/.test(person.role));
            for (const name of [...new Set(lineup)]) {
              const person = people.find(p => normalizeSportsName(p.name) === normalizeSportsName(name));
              existing.push({ name, role: row.game.league === "NFL" ? "quarterback" : row.game.league === "MLB" ? "pitcher" : row.game.league === "NHL" ? "goalie" : "player",
                ...(person?.date ? { dob: person.date } : {}), ...(person?.jersey ? { jersey: person.jersey } : {}),
                lineupSourceUrl: evidence.sourceUrl, lineupSourceUpdated: `${starter.status} · ${evidence.observedAt}` });
            }
            input[side].people = existing;
          }
          const vote = runVotes(input);
          const simulation = await simulateMatchup(vote, evidence.stats);
          if (cancelled) return;
          const read = combinedSimulationRead(row.game, row.baseline, simulation, input, vote, evidence);
          const fingerprint = row.fingerprint + "|" + JSON.stringify({ stats: evidence.stats, starters: evidence.starters, votes: vote.votes });
          setRows(current => current.map(item => item.game.id === row.game.id ? { ...item, input, vote, baseline: read, candidate: read, fingerprint } : item));
        } catch {
          if (!cancelled) setRows(current => current.map(item => item.game.id === row.game.id ? { ...item, simulationError: "Automatic simulation unavailable; the saved forecast is unchanged." } : item));
        }
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [simulationRevision, catalog]);

  useEffect(() => {
    if (!ready || loading || !injuriesSettled) return;
    setDesk((current) => reconcileDesk(current, league, date, rows.filter(row => row.baseline.simulation)));
  }, [ready, loading, injuriesSettled, league, date, rows]);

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
  const visible = (loading ? [] : games)
    .filter((game) => !favoritesOnly || desk.favorites.includes(game.homeTeam) || desk.favorites.includes(game.awayTeam))
    .map((game) => ({ game, baseline: readFor(game.id)?.baseline.simulation ? readFor(game.id)?.baseline : undefined }));
  const open = gameId ? readFor(gameId) : undefined;
  const selected = gameId ? games.find((game) => game.id === gameId) : undefined;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {saveFailed && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Browser storage is unavailable. New desk changes remain open here but won’t survive a reload; previous saves are untouched.
        </p>
      )}
      <header className="space-y-3 border-b border-border pb-5">
        <p className="text-xs font-bold uppercase tracking-wide text-primary">{date === today ? "Tonight" : "Slate"}</p>
        <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">{date === today ? "Tonight's board" : "The board"}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">Numerology + pregame evidence</p>
      </header>
      <>
          <div className="chip-row" aria-label="Sport">
            {SPORTS.map((item) => (
              <Button variant="ghost" key={item.id} type="button" aria-pressed={sport.id === item.id} onClick={() => go({ sport: item.id, league: item.leagues[0], game: null })} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${sport.id === item.id ? "bg-foreground text-background" : "border border-border text-muted-foreground"}`}>
                {item.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            {sport.leagues.length > 1 && (
              <label className="text-xs font-semibold text-muted-foreground">League
                <select aria-label="League" value={league} onChange={(event) => go({ league: event.target.value, game: null })} className="mt-1 block min-h-11 rounded-lg border border-border bg-card px-3 text-sm text-foreground">
                  {sport.leagues.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
            <label className="text-xs font-semibold text-muted-foreground">Date
              <input aria-label="Slate date" type="date" value={date} onChange={(event) => go({ date: event.target.value, game: null })} className="mt-1 block h-11 rounded-lg border border-border bg-card px-3 text-sm text-foreground [color-scheme:dark]" />
            </label>
            <Button variant="ghost" type="button" onClick={() => go({ date: shift(date, 1), game: null })} className="min-h-11 rounded-lg border border-border px-3 text-sm text-foreground">Next day</Button>
            <Button variant="ghost" type="button" aria-pressed={favoritesOnly} onClick={() => go({ favorites: favoritesOnly ? null : "1" })} className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${favoritesOnly ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground"}`}>My teams</Button>
          </div>
          <div className="chip-row">
            {Array.from({ length: 7 }, (_, index) => {
              const day = shift(today, index);
              const label = index === 0 ? "Today" : kick(`${day}T17:00:00Z`).split(",")[0];
              return (
                <Button variant="ghost" key={day} type="button" aria-pressed={date === day} onClick={() => go({ date: day, game: null })} className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${date === day ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground"}`}>
                  {label}
                </Button>
              );
            })}
          </div>
          {gameId && !open ? <p className="rounded-xl border border-border bg-card px-4 py-8 text-sm text-muted-foreground">{selected ? `Reading ${selected.awayTeam} at ${selected.homeTeam}.` : loading ? "Loading this slate." : "That game is not on this slate."}</p> : null}
          {open ? (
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
            <Board loading={loading} error={error} date={date} league={league} rows={visible} favorites={desk.favorites} snapshotFor={snapshotFor} onOpen={openGame} onStar={starTeam} />
          )}
        </>
    </div>
  );
}

function Board({ loading, error, date, league, rows, favorites, snapshotFor, onOpen, onStar }: { loading: boolean; error: string; date: string; league: string; rows: { game: ESPNGame; baseline?: DeskRead }[]; favorites: string[]; snapshotFor: (id: string) => ReturnType<DeskState["calls"]["find"]>; onOpen: (id: string) => void; onStar: (team: string) => void }) {
  const rank = { Strong: 3, Play: 2, Lean: 1, Pass: 0 };
  const spotlight = rows.reduce<{ game: ESPNGame; read: DeskRead; play: ReturnType<typeof bestPlay> } | null>((best, row) => {
    if (!row.baseline) return best;
    const play = bestPlay(row.baseline);
    if (play.grade !== "Strong" && play.grade !== "Play") return best;
    if (!best) return { game: row.game, read: row.baseline, play };
    const better = rank[play.grade] > rank[best.play.grade] || (play.grade === best.play.grade && Math.abs(row.baseline.edge) > Math.abs(best.read.edge));
    return better ? { game: row.game, read: row.baseline, play } : best;
  }, null);
  const graded = rows.filter((row) => row.baseline);
  const plays = graded.filter((row) => {
    const grade = row.baseline ? bestPlay(row.baseline).grade : "Pass";
    return grade === "Strong" || grade === "Play";
  }).length;
  const leans = graded.filter((row) => row.baseline && !row.baseline.avoid && bestPlay(row.baseline).grade === "Lean").length;
  const avoids = graded.filter((row) => row.baseline?.avoid).length;
  return (
    <section className="space-y-4" aria-label={`${league} board`}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">{league}</h2>
          <p className="text-xs text-muted-foreground">{date}{loading ? "" : graded.length ? ` · ${plays} plays · ${leans} leans · ${avoids} avoid` : ""}</p>
        </div>
      </div>
      {loading ? <p className="sr-only">Loading this slate.</p> : null}
      {loading ? <div className="grid gap-3 lg:grid-cols-2" aria-hidden="true">{[0, 1, 2, 3].map((item) => <div key={item} className="h-44 rounded-2xl border border-border bg-card" />)}</div> : null}
      {!loading && spotlight ? (
        <Button variant="ghost" type="button" onClick={() => onOpen(spotlight.game.id)} className="w-full overflow-hidden rounded-2xl border border-primary/50 bg-card text-left">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Tonight's play</p>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold uppercase ${gradeClass(spotlight.play.grade)}`}>{spotlight.play.grade} · {marketLabel(spotlight.play.market)}</span>
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-4 sm:px-5">
            <TeamMark name={spotlight.game.awayTeam} abbr={spotlight.game.awayAbbr} logo={spotlight.game.awayLogo} />
            <p className="text-xs font-bold text-muted-foreground">AT</p>
            <TeamMark name={spotlight.game.homeTeam} abbr={spotlight.game.homeAbbr} logo={spotlight.game.homeLogo} />
          </div>
          <div className="border-t border-border bg-primary/10 px-4 py-4 sm:px-5">
            <CallLines read={spotlight.read} play={spotlight.play} large />
          </div>
        </Button>
      ) : null}
      {!loading && !spotlight && rows.length ? <p className="rounded-2xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">{rows.some((row) => row.baseline) ? "No play on this slate. The leans are on the cards." : "Reading the slate."}</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {!loading && !rows.length ? <p className="rounded-2xl border border-border bg-card px-4 py-10 text-sm text-muted-foreground">No {league} games on this date{favorites.length ? " for your teams" : ""}.</p> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((row) => {
          const saved = snapshotFor(row.game.id);
          return (
            <GameCard
              key={row.game.id}
              game={row.game}
              read={saved?.baseline.read.simulation ? saved.baseline.read : row.baseline}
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
    </section>
  );
}

function CallLines({ read, play, large, scoreline }: { read: DeskRead; play: { selection: string }; large?: boolean; scoreline?: string }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-primary">Expected to win · Combined model</p>
        <p className={`font-display font-bold ${large ? "text-2xl" : "text-lg"}`}>{read.pickName}</p>
      </div>
      {play.selection !== read.pickName ? <p className="text-sm font-semibold text-foreground">{play.selection}</p> : null}
      <SimulationProbabilities simulation={read.simulation} homeTeam={read.simulationInput?.input.home.name ?? "Home"} awayTeam={read.simulationInput?.input.away.name ?? "Away"} />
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
        <Button variant="ghost" type="button" onClick={() => onOpen(game.id)} className="min-w-0 flex-1 text-left">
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
        </Button>
        <div className="flex flex-col justify-center gap-1 border-l border-border px-2">
          <StarButton on={awayOn} label={game.awayTeam} onClick={() => onStar(game.awayTeam)} />
          <StarButton on={homeOn} label={game.homeTeam} onClick={() => onStar(game.homeTeam)} />
        </div>
      </div>
    </article>
  );
});

function StarButton({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <Button variant="ghost" type="button" aria-label={`${on ? "Unfavorite" : "Favorite"} ${label}`} aria-pressed={on} onClick={onClick} className={`grid h-11 w-11 place-items-center rounded-lg border ${on ? "border-primary text-primary" : "border-border text-muted-foreground"}`}><Star size={16} className={on ? "fill-current" : ""} /></Button>;
}

function Matchup({ row, desk, snapshot, onBack, onStar, onSave, catalog }: { row: SlateRow; desk: DeskState; snapshot: ReturnType<DeskState["calls"]["find"]>; onBack: () => void; onStar: (team: string) => void; onSave: (note: string) => void; catalog: ReturnType<typeof useSportsCatalog> }) {
  const read = snapshot?.baseline.read.simulation ? snapshot.baseline.read : row.baseline;
  const play = bestPlay(read);
  const drifted = Boolean(snapshot && snapshot.fingerprint !== row.fingerprint && row.game.status !== "pre");
  const [note, setNote] = useState(snapshot?.note ?? "");
  useEffect(() => setNote(snapshot?.note ?? ""), [snapshot?.note, snapshot?.id]);
  const starters = read.simulationInput?.starters;

  const start = row.game.startTime ? new Date(row.game.startTime) : new Date();
  const gameDate = centralDateParts(start);
  const year = gameDate.year;
  const month = gameDate.month;
  const day = gameDate.day;
  const kickoffHour = start.getHours();
  const awayMeta = getTeamMeta(row.game.awayTeam);
  const homeMeta = getTeamMeta(row.game.homeTeam);
  const tri = (d?: readonly number[]) => (d ? [d[0], d[1], d[2]] as [number, number, number] : undefined);
  const input = read.simulationInput?.input ?? row.input;
  const voteResult = read.simulationInput?.vote ?? row.vote ?? { votes: [], home: 0, away: 0 };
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
      <Button variant="ghost" type="button" onClick={onBack} className="min-h-11 text-sm font-semibold text-primary">Back to {row.game.league} board</Button>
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
        {read.simulation ? <CallLines read={read} play={play} large /> : <p role="status" className="text-sm text-muted-foreground">Running 1,000,000 simulations…</p>}
      </div>
      <MonteCarloPanel vote={voteResult} homeTeam={row.game.homeTeam} awayTeam={row.game.awayTeam} stats={read.simulationInput?.stats} simulation={read.simulation} managed error={row.simulationError} />
      <section className="grid gap-3">
        {(read.simulation ? read.markets : []).map((market) => {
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
            verdict={read.simulation ? read.pickName : "Simulation pending"}
            editable={false}
            part="all"
          />
        </div>
      </section>
      <form className="space-y-2 rounded-xl border border-border bg-card p-4" onSubmit={(event) => { event.preventDefault(); onSave(note); }}>
        <label className="text-sm font-semibold" htmlFor="game-note">Note on this game</label>
        <textarea id="game-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" placeholder="What you want to remember about this read" />
        <Button variant="ghost" type="submit" className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Save game</Button>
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
