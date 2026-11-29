import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, Flame, Loader2, Search, ShieldAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UsDateInput } from "@/components/us-date-input";
import { SportPicker, type SportPickerEntry } from "./sport-picker";
import { fetchESPNGames, type ESPNGame } from "@/lib/espn";
import { loadAlignedPropsForGames, playerGematria, type ScoredPlayerProp, type RosterAthlete } from "@/lib/player-props";
import { useSportsCatalog } from "@/lib/sports-catalog";
import { useSportsTrainingProfile } from "./sports-training";
import { displayDate } from "@/lib/display-date";
import { computeFullDecode, FullDecode, parseDob } from "./FullDecode";
import { cipherLine } from "@/lib/sports-gematria";

export type PropSportOption = SportPickerEntry & { leagues: string[] };
type Props = { selectedDate: string; sports: PropSportOption[]; sportId: string | null; onBack: () => void; onSportChange: (id: string) => void; onDateChange: (date: string) => void; onRefresh: () => void; refreshing: boolean };
export function PlayerPropsBoard({ selectedDate, sports, sportId, onBack, onSportChange, onDateChange, onRefresh, refreshing }: Props) {
  const catalog = useSportsCatalog(), profile = useSportsTrainingProfile();
  const leaguesKey = sports.find(s => s.id === sportId)?.leagues.filter(l => l !== "UFC").join("|") ?? "";
  const [leagueChoice, setLeagueChoice] = useState("");
  const leagues = leaguesKey ? leaguesKey.split("|") : [];
  const league = leagues.includes(leagueChoice) ? leagueChoice : leagues[0] ?? "";
  const [games, setGames] = useState<ESPNGame[]>([]), [players, setPlayers] = useState<ScoredPlayerProp[]>([]), [missing, setMissing] = useState<RosterAthlete[]>([]);
  const [coverage, setCoverage] = useState({ totalScanned: 0, failedTeams: 0 });
  const [loading, setLoading] = useState(false), [error, setError] = useState("");
  const [revision, setRevision] = useState(0), [gameFilter, setGameFilter] = useState("all"), [propFilter, setPropFilter] = useState("all"), [query, setQuery] = useState(""), [limit, setLimit] = useState(20);
  useEffect(() => {
    if (!league) return;
    let stopped = false;
    setLoading(true); setError(""); setGames([]); setPlayers([]); setMissing([]); setGameFilter("all"); setPropFilter("all"); setLimit(20);
    (async () => {
      try {
        const [year, month, day] = selectedDate.split("-").map(Number);
        const slate = await fetchESPNGames(league, month, day, year);
        if (stopped) return;
        setGames(slate);
        const result = await loadAlignedPropsForGames(league, slate, selectedDate, catalog, profile, () => stopped);
        if (stopped) return;
        setPlayers(result.players); setMissing(result.missing); setCoverage(result);
      } catch { if (!stopped) setError("Sports feed unavailable. Retry roster scan."); }
      finally { if (!stopped) setLoading(false); }
    })();
    return () => { stopped = true; };
  }, [league, selectedDate, catalog, profile, revision]);
  const markets = useMemo(() => [...new Set(players.flatMap(p => p.propCalls))], [players]);
  const filtered = useMemo(() => players.filter(p => (gameFilter === "all" || p.gameId === gameFilter) && (propFilter === "all" || p.propCalls.includes(propFilter)) && `${p.name} ${p.teamName}`.toLowerCase().includes(query.toLowerCase())), [players, gameFilter, propFilter, query]);
  if (!sportId) return <div className="space-y-4"><Button variant="ghost" onClick={onBack}><ArrowLeft size={14} /> All sports</Button><SportPicker title="Player Props" eyebrow="Pick a sport" selectedDate={selectedDate} onDateChange={onDateChange} onRefresh={onRefresh} refreshing={refreshing} entries={sports.filter(s => s.id !== "More Sports" || s.leagues.includes("WNBA"))} onSelect={onSportChange} /></div>;
  return <div className="mx-auto w-full max-w-5xl space-y-5" data-testid="player-props-board">
    <header className="flex flex-wrap justify-between items-end gap-4 border-b border-border pb-5">
      <div><Button variant="ghost" size="sm" onClick={onBack} className="mb-2 px-0 text-muted-foreground"><ArrowLeft size={14} /> All sports</Button><p className="text-xs font-bold uppercase text-primary">{sportId} · Player Props</p><h1 className="mt-1 font-display text-3xl font-bold">Roster alignment</h1></div>
      <label className="text-xs text-muted-foreground">Game date<UsDateInput value={selectedDate} onChange={d => d && onDateChange(d)} label="Player Props game date" className="mt-1 block w-36 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground" /></label>
    </header>
    <div className="flex flex-wrap gap-2" aria-label="Player Props sport selector">{sports.map(s => <Button key={s.id} size="sm" variant={s.id === sportId ? "default" : "outline"} onClick={() => onSportChange(s.id)} aria-pressed={s.id === sportId}>{s.label}</Button>)}</div>
    <div className="grid gap-3 sm:grid-cols-2">
      {leagues.length > 1 && <label className="text-xs text-muted-foreground">League<select aria-label="Player Props league" value={league} onChange={e => setLeagueChoice(e.target.value)} className="mt-1 block w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground">{leagues.map(l => <option key={l}>{l}</option>)}</select></label>}
      <label className="text-xs text-muted-foreground">Matchup<select aria-label="Player Props matchup" value={gameFilter} onChange={e => setGameFilter(e.target.value)} className="mt-1 block w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground"><option value="all">All games · {games.length}</option>{games.map(g => <option key={g.id} value={g.id}>{g.awayAbbr || g.awayTeam} @ {g.homeAbbr || g.homeTeam}</option>)}</select></label>
      <label className="text-xs text-muted-foreground">Prop watchlist<select aria-label="Prop market" value={propFilter} onChange={e => { setPropFilter(e.target.value); setLimit(20); }} className="mt-1 block w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground"><option value="all">All player roles</option>{markets.map(m => <option key={m}>{m}</option>)}</select></label>
      <label className="text-xs text-muted-foreground">Player or team<div className="mt-1 flex items-center gap-2 rounded-md border border-border bg-card px-3"><Search size={14} /><input aria-label="Search players" value={query} onChange={e => { setQuery(e.target.value); setLimit(20); }} className="w-full bg-transparent py-2 text-sm text-foreground outline-none" /></div></label>
    </div>
    <div className="flex flex-wrap justify-between items-center gap-3 border-y border-border py-3 text-xs"><span className="flex items-center gap-2 text-muted-foreground"><Users size={15} className="text-primary" />{loading ? "Reading full rosters…" : `${players.length} decoded / ${coverage.totalScanned} rostered · ${games.length} games`}</span><Button size="sm" variant="outline" disabled={loading} onClick={() => setRevision(n => n + 1)}>Retry roster scan</Button></div>
    <p className="text-xs text-muted-foreground">Energy alignment, not stat probabilities. Prop thresholds are watchlists, not live lines; roster membership does not confirm playing time.</p>
    {loading ? <div className="flex justify-center items-center gap-3 py-20 text-muted-foreground" role="status"><Loader2 className="animate-spin text-primary" size={20} />Scanning {league} rosters</div> : error ? <p role="alert" className="py-10 text-destructive">{error}</p> : <>
      {coverage.failedTeams > 0 && <p className="text-sm text-destructive" role="status">{coverage.failedTeams} team rosters unavailable; this is a partial board.</p>}
      {games.length === 0 ? <p className="py-10 text-center text-muted-foreground">No {league} games available for {displayDate(selectedDate)}.</p> : filtered.length === 0 ? <p className="py-10 text-center text-muted-foreground">{players.length ? "No players match these filters." : "No dated roster players available for this slate. No birthdays are guessed."}</p> : <>
        <div className="flex justify-between items-center"><h2 className="font-display text-lg font-bold">Most aligned players</h2><span className="text-xs text-muted-foreground">{filtered.length} players</span></div>
        <section className="grid gap-3 md:grid-cols-2" aria-label="Aligned players">{filtered.slice(0, limit).map((p, i) => <PlayerCard key={`${p.league}:${p.gameId}:${p.id}`} player={p} rank={i + 1} />)}</section>
        {filtered.length > limit && <Button variant="outline" onClick={() => setLimit(n => n + 20)} className="w-full">Show more players ({filtered.length - limit})</Button>}
      </>}
      {missing.length > 0 && <details className="border-t border-border py-4"><summary className="cursor-pointer text-sm text-muted-foreground">Missing full birthdays · {missing.length} players</summary><ul className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">{missing.map(p => <li key={`${p.gameId}:${p.id}`} className="flex gap-2 items-center"><ShieldAlert size={13} className="text-destructive" />{p.name} · {p.teamAbbr}{p.sourceUrl && <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="text-primary underline">Source</a>}</li>)}</ul></details>}
    </>}
  </div>;
}
function PlayerCard({ player: p, rank }: { player: ScoredPlayerProp; rank: number }) {
  const [open, setOpen] = useState(false);
  const data = useMemo(() => open ? computeFullDecode([{ kind: "player", side: p.isHome ? "home" : "away", name: p.name, role: p.position === "QB" ? "quarterback" : "player", date: parseDob(p.dob), jersey: p.jersey, dateSourceUrl: p.sourceUrl }], [p.input.year,p.input.month,p.input.day], p.input.hour ?? null, {}, p.input.gameStartTime, p.input.venueTimeZone, true) : null, [open, p]);
  const gematria = useMemo(() => open ? playerGematria(p) : null, [open, p]);
  return <article className="min-w-0 rounded-lg border border-border bg-card p-4" data-testid="player-prop-card">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex gap-3"><span className="font-display text-xl font-bold text-primary">{rank.toString().padStart(2,"0")}</span><div className="min-w-0"><h3 className="font-display text-lg font-bold break-words">{p.name}</h3><p className="text-xs text-muted-foreground">{p.teamAbbr || p.teamName} · {p.position || "Player"}{p.jersey ? ` · #${p.jersey}` : ""}</p><p className="mt-1 text-xs text-muted-foreground">{p.isHome ? "vs" : "@"} {p.opponentAbbr || p.opponentName}</p></div></div><span className={`shrink-0 flex items-center gap-1 text-xs font-bold ${p.score < 0 ? "text-destructive" : "text-primary"}`}><Flame size={14} />{p.alignment}</span></div>
    <div className="mt-4 flex flex-wrap gap-2">{p.propCalls.map(call => <span key={call} className="text-xs font-semibold text-primary">{call}</span>)}</div>
    <p className="mt-3 text-xs text-muted-foreground">{p.signals.find(s => s.delta > 0)?.label ?? (p.score < 0 ? "Competing signals — caution" : "No positive player signal on this date")}</p>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3"><span className="text-[11px] text-muted-foreground">LP {p.lifePathLabel} · Personal Day {p.personalDayLabel}</span><Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(v => !v)} className="h-7 px-0 text-xs text-primary">Full decode <ChevronDown size={13} className={open ? "rotate-180" : ""} /></Button></div>
    {open && data && <div className="mt-3 space-y-3"><p className="text-xs text-muted-foreground">Birthday {displayDate(p.dob ?? "")} · {p.status ?? "Roster status not provided"}{p.sourceUrl && <> · <a className="text-primary underline" href={p.sourceUrl} target="_blank" rel="noreferrer">Provider source</a></>}</p><FullDecode title={`${p.name} · Player energy`} data={data} homeName={p.input.home.name} awayName={p.input.away.name} verdict={p.alignment} editable={false} part="player" partThreeTitle="PLAYER ENERGY" /><details><summary className="text-xs text-primary cursor-pointer">Weighted signals</summary><ul className="mt-2 space-y-2 text-xs">{p.signals.map((s,i) => <li key={i} className={s.delta < 0 ? "text-destructive" : "text-muted-foreground"}>{s.label} · {s.delta > 0 ? "+" : ""}{s.delta.toFixed(2)}</li>)}</ul></details>{gematria && <details><summary className="text-xs text-primary cursor-pointer">Five-cipher gematria</summary><ul className="mt-2 space-y-2 text-xs text-muted-foreground">{gematria.names.filter(n => n.name === p.name).map(n => <li key={`${n.role}:${n.name}`} className="break-words">{n.name} · {cipherLine(n.ciphers)}</li>)}{gematria.hits.map((hit,i) => <li key={i}>{hit}</li>)}</ul></details>}{p.ageCaution && <p className="text-[11px] text-muted-foreground">Uploaded CUE reading: {p.ageCaution}. Not a medical assessment.</p>}</div>}
  </article>;
}
