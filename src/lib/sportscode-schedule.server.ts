const SPORTS = ["NFL", "NBA", "NHL", "Soccer", "MLB", "UFC"] as const;
export type SportsCodeLeague = (typeof SPORTS)[number];

const CIRCUITS: Record<Exclude<SportsCodeLeague, "MLB">, string> = {
  NFL: "football/nfl",
  NBA: "basketball/nba",
  NHL: "hockey/nhl",
  Soccer: "soccer/all",
  UFC: "mma/ufc",
};

const centralDateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function centralTime(stamp: string, zone = "America/Chicago"): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(stamp));
}

function isoDate(stamp: string | number): string {
  return centralDateFmt.format(new Date(stamp));
}

function plusDays(date: string, n: number): string {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}

function canonical(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(fc|afc|sc|cf|cd|sl|ac|ca|club|sporting|de|the)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/^losangeles/, "la")
    .replace(/^manchesterutd/, "manchesterunited")
    .replace(/^manutd/, "manchesterunited");
}

export function isLeague(value: string): value is SportsCodeLeague {
  return (SPORTS as readonly string[]).includes(value);
}

export function isIsoDay(value: string): boolean {
  return /^(?:19[6-9]\d|20[0123]\d)-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value));
}

export interface CalendarGame {
  a: string;
  b: string;
  stamp: string;
  league: SportsCodeLeague;
  date: string;
  time: string;
  competition: string;
  week?: number;
  city?: string;
  venue?: string;
  id?: string | number;
  logos?: (string | undefined)[];
  teamIds?: (string | undefined)[];
  circuit?: string;
  bout?: string;
  segment?: string;
  division?: string;
  birthA?: string;
  birthB?: string;
}

export function gameKey(g: Pick<CalendarGame, "league" | "date" | "a" | "b" | "id" | "time">): string {
  return [g.league, g.date, canonical(g.a), canonical(g.b), g.league === "MLB" ? g.id || g.time : ""].join("-");
}

export function feedUrl(league: SportsCodeLeague, day: string): string {
  if (league === "MLB") {
    return `https://statsapi.mlb.com/api/v1/schedule?sportId=1&hydrate=venue&date=${day}`;
  }
  const dates = day.replaceAll("-", "");
  const range = league === "UFC" || league === "Soccer" ? `-${plusDays(day, 1).replaceAll("-", "")}` : "";
  return `https://site.api.espn.com/apis/site/v2/sports/${CIRCUITS[league]}/scoreboard?limit=500&dates=${dates}${range}`;
}

export function parseCalendarFeed(league: SportsCodeLeague, day: string, json: any): CalendarGame[] {
  const rows: CalendarGame[] = [];
  const add = (a: string | undefined, b: string | undefined, stamp: string | undefined, info: Partial<CalendarGame> = {}) => {
    if (!a || !b || a === b || !stamp || !Number.isFinite(Date.parse(stamp)) || isoDate(stamp) !== day) return;
    rows.push({ a, b, stamp, league, date: day, time: centralTime(stamp), competition: league, ...info });
  };
  if (league === "MLB") {
    if (!Array.isArray(json?.dates)) return rows;
    for (const cal of json.dates) {
      for (const g of cal.games || []) {
        if (/cancel|postpone/i.test(g.status?.detailedState || "")) continue;
        add(g.teams?.away?.team?.name, g.teams?.home?.team?.name, g.gameDate, {
          venue: g.venue?.name,
          city: g.venue?.location?.city,
          id: g.gamePk,
        });
      }
    }
    return rows;
  }
  if (!Array.isArray(json?.events)) return rows;
  for (const e of json.events) {
    for (const c of e.competitions || []) {
      if (league !== "UFC" && /cancel|postpone/i.test(c.status?.type?.description || "")) continue;
      const ufc = league === "UFC";
      const competitors = c.competitors || [];
      const home = competitors.find((v: any) => v.homeAway === "home") || competitors[0];
      const away = competitors.find((v: any) => v !== home);
      const title = (v: any) => v?.team?.displayName || v?.athlete?.displayName || v?.athlete?.fullName;
      const venue = c.venue || e.venue || e.venues?.[0];
      const stamp = ufc ? e.date : c.date || e.date;
      const info: Partial<CalendarGame> = {
        competition: ufc
          ? e.name
          : league === "Soccer"
            ? e.league?.name || e.season?.slug?.replace(/-/g, " ") || "Soccer"
            : league,
        week: e.week?.number,
        city: venue?.address?.city,
        venue: venue?.fullName,
        id: c.id || e.id,
        logos: [away?.team?.logo, home?.team?.logo],
        teamIds: [away?.team?.id, home?.team?.id],
        circuit: e.league?.slug,
      };
      if (ufc) {
        info.bout = c.status?.type?.description;
        info.segment = "Event";
        info.division = c.type?.text || c.type?.abbreviation;
        if (away?.athlete?.dateOfBirth) info.birthA = String(away.athlete.dateOfBirth).slice(0, 10);
        if (home?.athlete?.dateOfBirth) info.birthB = String(home.athlete.dateOfBirth).slice(0, 10);
      }
      add(title(away), title(home), stamp, info);
    }
  }
  return rows;
}

export async function fetchCalendarGames(league: SportsCodeLeague, day: string): Promise<CalendarGame[]> {
  const res = await fetch(feedUrl(league, day), {
    signal: AbortSignal.timeout(12000),
    headers: { accept: "application/json", "user-agent": "SportsCode/1.0" },
  });
  if (!res.ok) throw new Error(`Upstream calendar returned ${res.status}`);
  const json = await res.json();
  return parseCalendarFeed(league, day, json);
}

function mapInjuryStatus(raw: string): string {
  const s = String(raw || "").toLowerCase();
  if (s.includes("out")) return "out";
  if (s.includes("inactive")) return "inactive";
  if (s.includes("reserve") || s === "ir") return "reserve";
  if (s.includes("doubtful")) return "doubtful";
  if (s.includes("questionable")) return "questionable";
  if (s.includes("probable")) return "probable";
  if (s.includes("day-to-day") || s.includes("day to day")) return "day-to-day";
  if (s.includes("available") || s.includes("active")) return "available";
  return "unverified";
}

function starterUnit(league: SportsCodeLeague, pos: string): string {
  if (league === "NBA") return "Starting five";
  if (league === "Soccer") return "Starting XI";
  if (league === "NHL") return pos === "G" ? "Starting goalie" : "Starting lineup";
  if (league === "MLB") return pos === "P" ? "Starting pitcher" : "Batting order";
  return "Starting lineup";
}

export async function fetchGameAvailability(league: SportsCodeLeague, day: string, targetKey: string) {
  const checkedAt = new Date().toISOString();
  const games = await fetchCalendarGames(league, day);
  const match = games.find((g) => gameKey(g) === targetKey);
  if (!match) {
    return { checkedAt, updated: false, bout: null, sides: [] };
  }
  if (league === "UFC") {
    return { checkedAt, updated: Boolean(match.bout), bout: match.bout || null, sides: [] };
  }
  if (league === "MLB" || !match.id) {
    return {
      checkedAt,
      updated: false,
      bout: null,
      sides: [
        { team: match.a, players: [], sources: [] },
        { team: match.b, players: [], sources: [] },
      ],
    };
  }
  const circuit = league === "Soccer" && match.circuit ? `soccer/${match.circuit}` : CIRCUITS[league];
  const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/${circuit}/summary?event=${encodeURIComponent(String(match.id))}`;
  const res = await fetch(summaryUrl, {
    signal: AbortSignal.timeout(12000),
    headers: { accept: "application/json", "user-agent": "SportsCode/1.0" },
  });
  if (!res.ok) {
    return {
      checkedAt,
      updated: false,
      bout: null,
      sides: [
        { team: match.a, players: [], sources: [] },
        { team: match.b, players: [], sources: [] },
      ],
    };
  }
  const summary: any = await res.json();
  const byTeam = new Map<string, { team: string; players: any[]; sources: string[] }>();
  const ensure = (name: string) => {
    const k = canonical(name);
    let entry = byTeam.get(k);
    if (!entry) {
      entry = { team: name, players: [], sources: [summaryUrl] };
      byTeam.set(k, entry);
    }
    return entry;
  };
  const sideA = ensure(match.a);
  const sideB = ensure(match.b);

  // Starters from boxscore.players or rosters
  for (const group of summary?.boxscore?.players || []) {
    const teamName = group?.team?.displayName || "";
    const entry = byTeam.get(canonical(teamName));
    if (!entry) continue;
    for (const statBlock of group?.statistics || []) {
      for (const row of statBlock?.athletes || []) {
        if (!row?.starter) continue;
        const ath = row.athlete || {};
        const name = ath.displayName || ath.fullName;
        if (!name) continue;
        const pos = ath.position?.abbreviation || "";
        const dob = typeof ath.dateOfBirth === "string" ? ath.dateOfBirth.slice(0, 10) : undefined;
        entry.players.push({
          name,
          pos,
          unit: starterUnit(league, pos),
          status: "starter",
          reason: "",
          ...(dob ? { dob } : {}),
          ...(ath.jersey ? { number: String(ath.jersey) } : {}),
        });
      }
    }
  }

  for (const roster of summary?.rosters || []) {
    const teamName = roster?.team?.displayName || "";
    const entry = byTeam.get(canonical(teamName));
    if (!entry) continue;
    for (const row of roster?.roster || []) {
      if (!row?.starter) continue;
      const ath = row.athlete || {};
      const name = ath.displayName || ath.fullName;
      if (!name) continue;
      const pos = row.position?.abbreviation || ath.position?.abbreviation || "";
      if (entry.players.some((p) => canonical(p.name) === canonical(name) && p.status === "starter")) continue;
      const dob = typeof ath.dateOfBirth === "string" ? ath.dateOfBirth.slice(0, 10) : undefined;
      entry.players.push({
        name,
        pos,
        unit: starterUnit(league, pos),
        status: "starter",
        reason: "",
        ...(dob ? { dob } : {}),
        ...(row.jersey || ath.jersey ? { number: String(row.jersey || ath.jersey) } : {}),
      });
    }
  }

  // Injuries from summary.injuries
  for (const group of summary?.injuries || []) {
    const teamName = group?.team?.displayName || "";
    const entry = byTeam.get(canonical(teamName));
    if (!entry) continue;
    for (const inj of group?.injuries || []) {
      const ath = inj?.athlete || {};
      const name = ath.displayName || ath.fullName;
      if (!name) continue;
      const pos = ath.position?.abbreviation || "";
      const status = mapInjuryStatus(inj.status || inj.type?.description || "");
      const reason = inj.details?.type || inj.shortComment || inj.longComment || "";
      const dob = typeof ath.dateOfBirth === "string" ? ath.dateOfBirth.slice(0, 10) : undefined;
      entry.players.push({
        name,
        pos,
        unit: "Injury report",
        status,
        reason: String(reason).slice(0, 120),
        ...(status === "unverified" ? { notice: "Game status unconfirmed" } : {}),
        ...(dob ? { dob } : {}),
        ...(ath.jersey ? { number: String(ath.jersey) } : {}),
      });
    }
  }

  const updated = sideA.players.length > 0 || sideB.players.length > 0;
  return {
    checkedAt,
    updated,
    bout: null,
    sides: [sideA, sideB],
  };
}