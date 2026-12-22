import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, Flame, Loader2, Search, ShieldAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UsDateInput } from "@/components/us-date-input";
import { SportPicker, type SportPickerEntry } from "./sport-picker";
import { clearESPNGamesCache, fetchESPNGames, type ESPNGame } from "@/lib/espn";
import { strictBoard, STRICT_BOARD_CAP } from "@/lib/strict-props";
import { loadAlignedPropsForGames, type ScoredPlayerProp, type RosterAthlete } from "@/lib/player-props";
import { useSportsCatalog } from "@/lib/sports-catalog";
import { useSportsTrainingProfile } from "./sports-training";
import { displayDate } from "@/lib/display-date";
import { computeFullDecode, FullDecode, parseDob } from "./FullDecode";

export type PropSportOption = SportPickerEntry & { leagues: string[] };
type Props = {
  selectedDate: string;
  sports: PropSportOption[];
  sportId: string | null;
  onBack: () => void;
  onSportChange: (id: string) => void;
  onDateChange: (date: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
};

export function PlayerPropsBoard({ selectedDate, sports, sportId, onBack, onSportChange, onDateChange, onRefresh, refreshing }: Props) {
  const catalog = useSportsCatalog();
  const profile = useSportsTrainingProfile();
  const leaguesKey = sports.find((s) => s.id === sportId)?.leagues.filter((l) => l !== "UFC").join("|") ?? "";
  const [leagueChoice, setLeagueChoice] = useState("");
  const leagues = leaguesKey ? leaguesKey.split("|") : [];
  const league = leagues.includes(leagueChoice) ? leagueChoice : leagues[0] ?? "";
  const [games, setGames] = useState<ESPNGame[]>([]);
  const [players, setPlayers] = useState<ScoredPlayerProp[]>([]);
  const [missing, setMissing] = useState<RosterAthlete[]>([]);
  const [coverage, setCoverage] = useState({ totalScanned: 0, failedTeams: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [gameFilter, setGameFilter] = useState("all");
  const [propFilter, setPropFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const [sideFilter, setSideFilter] = useState<"all" | "Aligned" | "Mixed" | "Caution">("all");
  const [strict, setStrict] = useState(true);

  useEffect(() => {
    if (!league) return;
    let stopped = false;
    setLoading(true);
    setError("");
    setGames([]);
    setPlayers([]);
    setMissing([]);
    setGameFilter("all");
    setPropFilter("all");
    setSideFilter("all");
    setLimit(12);
    (async () => {
      try {
        const [year, month, day] = selectedDate.split("-").map(Number);
        const slate = await fetchESPNGames(league, month, day, year);
        if (stopped) return;
        setGames(slate);
        const result = await loadAlignedPropsForGames(league, slate, selectedDate, catalog, profile, () => stopped);
        if (stopped) return;
        setPlayers(result.players);
        setMissing(result.missing);
        setCoverage(result);
      } catch {
        if (!stopped) setError("Sports feed unavailable. Retry the roster scan.");
      } finally {
        if (!stopped) setLoading(false);
      }
    })();
    return () => {
      stopped = true;
    };
  }, [league, selectedDate, catalog, profile, revision]);

  const markets = useMemo(() => [...new Set(players.flatMap((p) => p.propCalls))], [players]);
  const filtered = useMemo(
    () =>
      players.filter(
        (p) =>
          (gameFilter === "all" || p.gameId === gameFilter) &&
          (propFilter === "all" || p.propCalls.includes(propFilter)) &&
          (sideFilter === "all" || p.alignment === sideFilter) &&
          `${p.name} ${p.teamName}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [players, gameFilter, propFilter, query, sideFilter],
  );
  const alignedCount = players.filter((p) => p.alignment === "Aligned").length;
  const shortBoard = useMemo(() => strictBoard(filtered), [filtered]);
  const shown = strict ? shortBoard : filtered.slice(0, limit);
  const leftOff = strict ? filtered.length - shortBoard.length : 0;

  if (!sportId) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft size={14} /> All sports
        </Button>
        <SportPicker
          selectedDate={selectedDate}
          onDateChange={onDateChange}
          onRefresh={onRefresh}
          refreshing={refreshing}
          entries={sports.filter((s) => s.id !== "More Sports" || s.leagues.includes("WNBA"))}
          onSelect={onSportChange}
          view="props"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5" data-testid="player-props-board">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <Button variant="ghost" size="sm" onClick={onBack} className="mb-2 px-0 text-muted-foreground">
            <ArrowLeft size={14} /> All sports
          </Button>
          <p className="text-xs font-bold uppercase tracking-wide text-primary">{sportId} · Player props</p>
          <h1 className="mt-1 font-display text-3xl font-bold">Roster alignment</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Every dated player on the slate, ranked by the same order-only decode as the game card. Prop labels are watchlists, not live lines.
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => { clearESPNGamesCache(); setRevision(v => v + 1); }}>Refresh player reads</Button>
        <label className="text-xs text-muted-foreground">
          Game date
          <UsDateInput
            value={selectedDate}
            onChange={(d) => d && onDateChange(d)}
            label="Player Props game date"
            className="mt-1 block w-36 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground"
          />
        </label>
      </header>

      <div className="flex flex-wrap gap-2" aria-label="Player Props sport selector">
        {sports.map((s) => (
          <Button key={s.id} size="sm" variant={s.id === sportId ? "default" : "outline"} onClick={() => onSportChange(s.id)} aria-pressed={s.id === sportId}>
            {s.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
        {leagues.length > 1 && (
          <label className="text-xs text-muted-foreground">
            League
            <select aria-label="Player Props league" value={league} onChange={(e) => setLeagueChoice(e.target.value)} className="mt-1 block min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground">
              {leagues.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs text-muted-foreground">
          Matchup
          <select aria-label="Player Props matchup" value={gameFilter} onChange={(e) => setGameFilter(e.target.value)} className="mt-1 block min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground">
            <option value="all">All games · {games.length}</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.awayAbbr || g.awayTeam} @ {g.homeAbbr || g.homeTeam}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Prop watchlist
          <select
            aria-label="Prop market"
            value={propFilter}
            onChange={(e) => {
              setPropFilter(e.target.value);
              setLimit(12);
            }}
            className="mt-1 block min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="all">All player roles</option>
            {markets.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Player or team
          <div className="mt-1 flex min-h-11 items-center gap-2 rounded-md border border-border bg-background px-3">
            <Search size={14} />
            <input
              aria-label="Search players"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(12);
              }}
              placeholder="Name or team"
              className="w-full bg-transparent py-2 text-sm text-foreground outline-none"
            />
          </div>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <Users size={15} className="text-primary" />
          {loading ? "Reading full rosters…" : `${players.length} decoded / ${coverage.totalScanned} rostered · ${alignedCount} aligned · ${games.length} games`}
        </span>
        <div className="flex flex-wrap gap-2" aria-label="Alignment filter">
          {(["all", "Aligned", "Mixed", "Caution"] as const).map((tone) => (
            <button
              key={tone}
              type="button"
              aria-pressed={sideFilter === tone}
              onClick={() => {
                setSideFilter(tone);
                setLimit(12);
              }}
              className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${sideFilter === tone ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}
            >
              {tone === "all" ? "All reads" : tone}
            </button>
          ))}
          <Button size="sm" variant="outline" disabled={loading} onClick={() => setRevision((n) => n + 1)}>
            Retry roster scan
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-border bg-card py-20 text-muted-foreground" role="status">
          <Loader2 className="animate-spin text-primary" size={20} />
          Scanning {league} rosters
        </div>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-card px-4 py-10 text-destructive">
          {error}
        </p>
      ) : (
        <>
          {coverage.failedTeams > 0 && (
            <p className="text-sm text-destructive" role="status">
              {coverage.failedTeams} team rosters unavailable. This is a partial board.
            </p>
          )}
          {games.length === 0 ? (
            <p className="rounded-xl border border-border bg-card py-10 text-center text-muted-foreground">No {league} games on {displayDate(selectedDate)}.</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-border bg-card py-10 text-center text-muted-foreground">
              {players.length ? "No players match these filters." : "No dated roster players for this slate. Birthdays are never guessed."}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold">{strict ? `Strict board · top ${STRICT_BOARD_CAP}` : "Full roster"}</h2>
                <div className="flex gap-2" aria-label="Board mode">
                  <button type="button" aria-pressed={strict} onClick={() => setStrict(true)} className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${strict ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>Strict board</button>
                  <button type="button" aria-pressed={!strict} onClick={() => setStrict(false)} className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${!strict ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>Full roster · {filtered.length}</button>
                </div>
              </div>
              {strict && (
                <p className="text-xs text-muted-foreground">
                  {league === "NFL"
                    ? "Only runners, receivers and tight ends who scored or had 3+ red-zone looks in their team's last six games, and whose Life Path, birth day or jersey lines up with today's numbers."
                    : "Only players whose Life Path, birth day or jersey lines up with today's numbers. Prior-game involvement is not checked for this league."}{" "}
                  {leftOff > 0 ? `${leftOff} players left off.` : ""} A short list, not a promise.
                </p>
              )}
              {shown.length === 0 ? (
                <p className="rounded-xl border border-border bg-card py-10 text-center text-muted-foreground">No player passes the strict rules for these filters. Open Full roster to see everyone.</p>
              ) : (
                <section className="grid gap-3 md:grid-cols-2" aria-label={strict ? "Strict board players" : "Aligned players"}>
                  {shown.map((p, i) => (
                    <PlayerCard key={`${p.league}:${p.gameId}:${p.id}`} player={p} rank={i + 1} />
                  ))}
                </section>
              )}
              {!strict && filtered.length > limit && (
                <Button variant="outline" onClick={() => setLimit((n) => n + 12)} className="w-full">
                  Show more players ({filtered.length - limit})
                </Button>
              )}
            </>
          )}
          {missing.length > 0 && (
            <details className="rounded-xl border border-border bg-card px-4 py-4">
              <summary className="cursor-pointer text-sm text-muted-foreground">Missing full birthdays · {missing.length} players</summary>
              <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                {missing.map((p) => (
                  <li key={`${p.gameId}:${p.id}`} className="flex items-center gap-2">
                    <ShieldAlert size={13} className="text-destructive" />
                    {p.name} · {p.teamAbbr}
                    {p.sourceUrl && (
                      <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                        Source
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function alignmentClass(alignment: string) {
  if (alignment === "Caution") return "border-destructive/40 text-destructive";
  if (alignment === "Aligned") return "border-primary/40 text-primary";
  return "border-border text-muted-foreground";
}

function PlayerCard({ player: p, rank }: { player: ScoredPlayerProp; rank: number }) {
  const [open, setOpen] = useState(false);
  const data = useMemo(
    () =>
      open
        ? computeFullDecode(
            [{ kind: "player", side: p.isHome ? "home" : "away", name: p.name, role: p.position === "QB" ? "quarterback" : "player", date: parseDob(p.dob), jersey: p.jersey, dateSourceUrl: p.sourceUrl }],
            [p.input.year, p.input.month, p.input.day],
            p.input.hour ?? null,
            {},
            p.input.gameStartTime,
            p.input.venueTimeZone,
            true,
          )
        : null,
    [open, p],
  );
  const energy = p.score > 0 ? `+${p.score}` : String(p.score);
  return (
    <article className="min-w-0 rounded-xl border border-border bg-card p-4" data-testid="player-prop-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-primary/10 font-display text-lg font-bold text-primary">{rank.toString().padStart(2, "0")}</span>
          <div className="min-w-0">
            <h3 className="break-words font-display text-lg font-bold">{p.name}</h3>
            <p className="text-xs text-muted-foreground">
              {p.teamAbbr || p.teamName} · {p.position || "Player"}
              {p.jersey ? ` · #${p.jersey}` : ""}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {p.isHome ? "vs" : "@"} {p.opponentAbbr || p.opponentName}
            </p>
          </div>
        </div>
        <span className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-xs font-bold ${alignmentClass(p.alignment)}`}>
          <Flame size={14} />
          {p.alignment} {energy}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {p.propCalls.length ? (
          p.propCalls.map((call) => (
            <span key={call} className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
              {call}
            </span>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">No role watchlist for this position</span>
        )}
      </div>
      {p.strict && (p.strict.exact.length > 0 || p.strict.family.length > 0) && (
        <ul className="mt-3 space-y-1 text-xs" data-testid="strict-reasons">
          {p.strict.exact.map((line) => <li key={line} className="font-semibold text-primary">● {line}</li>)}
          {p.strict.family.map((line) => <li key={line} className="text-muted-foreground">○ {line}</li>)}
          {p.strict.usage && <li className="text-muted-foreground">▸ {p.strict.usage}</li>}
        </ul>
      )}
      {p.touchdown && <details className="mt-3 rounded-lg border border-border p-3 text-xs"><summary className="cursor-pointer font-semibold text-primary">Touchdown evidence · {p.touchdown.games} prior team games</summary>
        {p.touchdown.games ? <div className="mt-2 space-y-2">
          <p>{p.touchdown.touchdowns} rushing / receiving TDs · scored in {p.touchdown.scoredGames}/{p.touchdown.games} games · 2+ TDs in {p.touchdown.multiGames}/{p.touchdown.games}. Passing TDs are excluded.</p>
          <p>Observed TD distances: {Object.entries(p.touchdown.bands).map(([band, n]) => `${band}: ${n}`).join(" · ")}</p>
          <p>{p.touchdown.redZone == null ? "Red-zone play detail unavailable." : `Red-zone rushes + targets: ${p.touchdown.redZone}/${p.touchdown.redZoneTeam} identified team opportunities across ${p.touchdown.redZoneGames} games. Incomplete/ambiguous play text is excluded; this is not snap share.`}</p>
          {p.touchdown.modelAny != null && <p>Poisson illustration: 1+ {(p.touchdown.modelAny * 100).toFixed(1)}% · 2+ {((p.touchdown.modelMulti ?? 0) * 100).toFixed(1)}%. Assumes a constant TD rate, includes team games even when a player was absent, and is not a calibrated betting probability.</p>}
          <p>Last six completed team games before kickoff only. No exact yardage forecast, no guarantee; evidence does not override the fixed decode order.</p>
          <div className="flex flex-wrap gap-2">{p.touchdown.sources.map((url, i) => <a key={url} href={url} target="_blank" rel="noreferrer" className="text-primary underline">Game {i + 1} source</a>)}</div>
        </div> : <p className="mt-2">No usable completed-game touchdown history. No frequency or probability is inferred.</p>}
        {p.touchdown.unavailable > 0 && <p className="mt-2 text-muted-foreground">{p.touchdown.unavailable} history request(s) unavailable; this sample is incomplete.</p>}
      </details>}
      <p className="mt-3 text-xs text-muted-foreground">{p.signals.find((s) => s.delta > 0)?.label ?? (p.score < 0 ? "Competing signals — caution" : "No positive player signal on this date")}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-xs text-muted-foreground">
          LP {p.lifePathLabel} · Year {p.personalYearLabel} · Month {p.personalMonthLabel}{p.dayMirror === 2 ? ` · #${p.jersey} is today's date` : p.dayMirror === 1 ? ` · #${p.jersey} reduces to today's date` : ""}
        </span>
        <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="h-8 px-2 text-xs text-primary">
          Full decode <ChevronDown size={13} className={open ? "rotate-180" : ""} />
        </Button>
      </div>
      {open && data && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-muted-foreground">
            Birthday {displayDate(p.dob ?? "")} · {p.status ?? "Roster status not provided"}
            {p.sourceUrl && (
              <>
                {" "}
                ·{" "}
                <a className="text-primary underline" href={p.sourceUrl} target="_blank" rel="noreferrer">
                  Provider source
                </a>
              </>
            )}
          </p>
          <FullDecode
            title={`${p.name} · Player energy`}
            data={data}
            homeName={p.input.home.name}
            awayName={p.input.away.name}
            verdict={p.alignment}
            editable={false}
            part="player"
            partThreeTitle="PLAYER ENERGY"
          />
          <details>
            <summary className="cursor-pointer text-xs text-primary">Reading signals</summary>
            <ul className="mt-2 space-y-2 text-xs">
              {p.signals.map((s, i) => (
                <li key={i} className={s.delta < 0 ? "text-destructive" : "text-muted-foreground"}>
                  {s.label} · {s.delta > 0 ? "Support" : "Caution"}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </article>
  );
}
