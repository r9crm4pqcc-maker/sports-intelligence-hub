const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const BOOKS = ["draftkings", "fanduel", "betmgm", "caesars", "espn bet", "fanatics", "bet365", "hard rock", "pointsbet", "betrivers", "draft kings"];

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function pad(n) {
  return String(n).padStart(2, "0");
}

function leagueOf(competition, hint) {
  if (["NFL", "NBA", "NHL", "MLB"].includes(competition)) return competition;
  if (["MLS", "Premier League", "La Liga", "Bundesliga", "Serie A", "Ligue 1", "Soccer"].includes(competition)) return "Soccer";
  if (hint === "UFC") return "UFC";
  return hint || "NFL";
}

function buildIndex(teams) {
  const entries = [];
  const last = new Map();
  for (const t of teams || []) {
    const names = [t.name, ...(t.aliases || [])];
    for (const name of names) {
      const k = norm(name);
      if (k.length < 4) continue;
      entries.push({ k, name: t.name, competition: t.competition || "" });
    }
    const tail = norm(t.name).split(" ").pop();
    if (tail && tail.length >= 4) {
      const row = last.get(tail) || [];
      row.push({ k: norm(t.name), name: t.name, competition: t.competition || "" });
      last.set(tail, row);
    }
  }
  entries.sort((a, b) => b.k.length - a.k.length);
  return { entries, last };
}

function findTeam(line, index) {
  const n = ` ${norm(line)} `;
  for (const e of index.entries) {
    if (n.includes(` ${e.k} `)) return e;
  }
  const words = norm(line).split(" ").filter(Boolean);
  const tail = words[words.length - 1];
  const hits = tail ? index.last.get(tail) : null;
  if (hits && hits.length === 1) return hits[0];
  return null;
}

function pullOdds(line) {
  const m = String(line).match(/(^|[^\d.])([+-]\d{3,4})(?!\d)/);
  if (!m) return { rest: line, odds: "" };
  const odds = m[2];
  const rest = `${line.slice(0, m.index)}${line.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim();
  return { rest, odds };
}

function pullSpread(line) {
  const m = String(line).match(/(^|[^\d.])([+-]\d{1,2}(?:\.\d+)?|\d{1,2}\.\d+)(?!\d)/);
  return m ? m[2] : "";
}

function matchDate(line) {
  const iso = line.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const slash = line.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);
  if (slash) return `${slash[3]}-${pad(slash[1])}-${pad(slash[2])}`;
  const named = line.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,)?\s+(20\d{2})\b/i);
  if (named) return `${named[3]}-${pad(MONTHS[named[1].toLowerCase()])}-${pad(named[2])}`;
  return "";
}

function classify(line, index) {
  const { rest, odds } = pullOdds(line);
  const ou = rest.match(/\b(over|under)\b\s*(\d{1,3}(?:\.\d+)?)/i);
  if (ou) {
    const side = ou[1].toLowerCase() === "over" ? "Over" : "Under";
    return { market: "total", pick: side, opponent: "", line: `${side === "Over" ? "o" : "u"}${ou[2]}`, odds, team: "" };
  }
  const prop = rest.match(/\b(anytime\s*tds?|anytime\s*touchdowns?|touchdowns?|to\s*score|points|rebounds|assists|yards|receptions|shots on goal|shots|goals|strikeouts|home runs|hits|saves)\b/i);
  const team = findTeam(rest, index);
  if (prop && !team) {
    const pick = rest
      .replace(prop[0], " ")
      .replace(/\b(anytime|any time)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    const lineLabel = /td|touchdown|to score/i.test(prop[0]) ? "Anytime TD" : prop[0].replace(/\s+/g, " ");
    if (pick) return { market: "player", pick, opponent: "", line: lineLabel, odds, team: "" };
  }
  if (!team) return null;
  const without = rest.replace(new RegExp(team.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ");
  const vs = without.split(/\bvs\.?\b|@/i);
  const other = vs.length > 1 ? findTeam(vs[1], index) : null;
  const spread = pullSpread(vs[0]);
  const base = { pick: team.name, opponent: other?.name || "", odds, competition: team.competition, team: "" };
  if (spread) return { market: "spread", ...base, line: spread };
  if (odds || other) return { market: "moneyline", ...base, line: "" };
  return { market: "bare", ...base, line: "" };
}

export function parseSlipText(text, teams) {
  const index = buildIndex(teams);
  const raw = String(text || "");
  const bookHit = BOOKS.find((b) => norm(raw).includes(b));
  let date = "";
  let sport = "";
  let stake = "";
  const stakeM = raw.match(/\b(?:stake|wager|risk|bet)\b[^$\d]{0,12}\$?\s*(\d+(?:\.\d+)?)/i);
  if (stakeM) stake = stakeM[1];
  const legs = [];
  for (const rawLine of raw.split(/\n/)) {
    const line = rawLine.trim();
    if (line.length < 3) continue;
    const foundDate = matchDate(line);
    if (foundDate) date = foundDate;
    const sportHit = line.match(/\b(NFL|NBA|NHL|MLB|UFC|Soccer)\b/);
    if (sportHit) sport = sportHit[1];
    const item = classify(line, index);
    if (!item) {
      const { rest, odds } = pullOdds(line);
      const spread = pullSpread(rest);
      const pick = rest
        .replace(/(^|[^\d.])([+-]\d{1,2}(?:\.\d+)?|\d{1,2}\.\d+)(?!\d)/, " ")
        .replace(/\b(vs\.?|at)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      if ((odds || spread) && pick.length > 2 && !/^(stake|wager|risk|bet)$/i.test(pick)) {
        legs.push({
          sport: sport || "NFL",
          date: date || null,
          market: spread ? "spread" : "moneyline",
          pick,
          opponent: "",
          team: "",
          line: spread,
          odds,
          stake: "",
        });
      }
      continue;
    }
    if (item.market === "bare") {
      const prev = legs[legs.length - 1];
      if (prev && !prev.opponent && prev.market !== "total" && prev.market !== "player") {
        prev.opponent = item.pick;
        continue;
      }
      legs.push({
        sport: leagueOf(item.competition, sport),
        date: date || null,
        market: "moneyline",
        pick: item.pick,
        opponent: "",
        team: "",
        line: "",
        odds: "",
        stake: "",
      });
      continue;
    }
    legs.push({
      sport: leagueOf(item.competition, sport),
      date: date || null,
      market: item.market,
      pick: item.pick,
      opponent: item.opponent,
      team: item.market === "player" ? "" : "",
      line: item.line,
      odds: item.odds,
      stake: "",
    });
  }
  if (legs[0] && stake) legs[0].stake = stake;
  return { book: bookHit ? bookHit.replace(/\b\w/g, (c) => c.toUpperCase()) : "", legs };
}

export async function readSlipText(text) {
  const { library } = await import("./library.mjs");
  const teams = (library.teams || []).filter((t) => t.kind === "team");
  return parseSlipText(text, teams);
}
