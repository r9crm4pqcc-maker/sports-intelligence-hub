export type ConfirmationLevel = "confirmed" | "probable" | "unconfirmed";

export interface StarterSummary {
  role: string;
  name: string | null;
  status: ConfirmationLevel;
  source: string;
  lineup?: string[];
}

export interface MatchupStarters {
  home: StarterSummary;
  away: StarterSummary;
}

const SOCCER_LEAGUES = new Set([
  "Premier League", "La Liga", "MLS", "Serie A", "Bundesliga", "Ligue 1", "UCL", "Liga MX", "Soccer",
]);

function isSoccerLeague(league: string): boolean {
  return SOCCER_LEAGUES.has(league) || /soccer|cup|liga|premier|serie|bundesliga|mls|ucl/i.test(league);
}

function roleLabelForLeague(league: string): string {
  if (league === "MLB") return "Starting Pitcher";
  if (league === "NHL") return "Starting Goalie";
  if (isSoccerLeague(league)) return "Goalkeeper & Starting XI";
  if (league === "NFL" || league === "College Football") return "Starting QB";
  return "Key Starter";
}

function posMatches(league: string, pos: string): boolean {
  const p = pos.trim().toUpperCase();
  if (league === "MLB") return p === "SP" || p === "STARTING PITCHER";
  if (league === "NHL") return p === "G" || p === "GOALIE" || p === "GOALTENDER";
  if (isSoccerLeague(league)) return p === "GK" || p === "G" || p === "GOALKEEPER";
  if (league === "NFL" || league === "College Football") return p === "QB" || p === "QUARTERBACK";
  return true;
}

/** Pure parser distinguishing confirmed starters (starter===true) from probables and unconfirmed feeds. */
export function parseConfirmedStarters(
  summary: any,
  league: string,
  homeTeamId?: string,
  awayTeamId?: string,
  rotowireGoalies?: { home?: { common: string; confirmedStarter?: boolean }; away?: { common: string; confirmedStarter?: boolean } } | null,
): MatchupStarters {
  const role = roleLabelForLeague(league);
  const soccer = isSoccerLeague(league);

  const extractSide = (side: "home" | "away", teamId?: string): StarterSummary => {
    if (league === "NHL" && rotowireGoalies?.[side]?.common) {
      const g = rotowireGoalies[side];
      if (!g) return { role, name: null, status: "unconfirmed", source: "Lineup not yet posted" };
      return {
        role,
        name: g.common,
        status: g.confirmedStarter ? "confirmed" : "probable",
        source: g.confirmedStarter ? "RotoWire confirmed goalie" : "RotoWire expected goalie",
      };
    }

    const competitors: any[] = summary?.header?.competitions?.[0]?.competitors ?? [];
    const comp = competitors.find((c) => c.homeAway === side || (teamId && String(c.team?.id) === String(teamId)));
    const resolvedTeamId = String(teamId || comp?.team?.id || "");

    // 1. Check explicit starter === true in summary.rosters
    const rosters: any[] = summary?.rosters ?? [];
    const teamRoster = rosters.find((r) => String(r.team?.id) === resolvedTeamId || r.homeAway === side);
    const rosterRows: any[] = teamRoster?.roster ?? [];
    const confirmedLineup: string[] = [];
    let confirmedKey: string | null = null;

    for (const row of rosterRows) {
      if (row?.starter !== true) continue;
      const name = String(row?.athlete?.displayName || row?.athlete?.fullName || "").trim();
      if (!name) continue;
      if (soccer && !confirmedLineup.includes(name)) confirmedLineup.push(name);
      const pos = String(row?.position?.abbreviation || row?.athlete?.position?.abbreviation || row?.position?.name || "");
      if (!confirmedKey && posMatches(league, pos)) {
        confirmedKey = name;
      }
    }

    if (confirmedKey || (soccer && confirmedLineup.length >= 11)) {
      return {
        role,
        name: confirmedKey,
        status: soccer && confirmedLineup.length < 11 ? "probable" : "confirmed",
        source: soccer && confirmedLineup.length < 11 ? "ESPN partial lineup" : "ESPN posted lineup",
        ...(soccer && confirmedLineup.length ? { lineup: confirmedLineup.slice(0, 11) } : {}),
      };
    }

    // 2. Check probable starter on competition competitor (e.g. MLB probable pitchers)
    const probable = comp?.probables?.[0];
    const probName = String(probable?.athlete?.displayName || probable?.athlete?.fullName || "").trim();
    if (probName) {
      return {
        role,
        name: probName,
        status: "probable",
        source: "ESPN probable starter",
      };
    }

    return {
      role,
      name: null,
      status: "unconfirmed",
      source: "Lineup not yet posted",
    };
  };

  return {
    home: extractSide("home", homeTeamId),
    away: extractSide("away", awayTeamId),
  };
}