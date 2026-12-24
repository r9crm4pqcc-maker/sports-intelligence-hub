import { factors as FOOT_FACTORS } from "./strength.mjs";
import { weights as BASE_FOOTBALL } from "./weights.mjs";
import { api } from "./api.mjs";
import { esc as e, fmt } from "./graphics.mjs";

const KEY = "sportscode-ticket-lab-v1";
const SEEN = "sportscode-import-seen-v1";
const ALGO = 2;
const GROUP_NAMES = [
  "Team Life Path",
  "Team founding day",
  "Team year and month",
  "Team lucky number",
  "Team zodiac year",
  "Player Life Path",
  "Player birthday",
  "Player year and month",
  "Player zodiac year",
  "Player and franchise zodiac",
  "Personal days",
  "Personal weeks and lucky number",
  "Jersey number",
  "Team name",
  "Player name",
  "Initial and vowel numbers",
  "Area code",
  "Player and city zodiac",
  "Player and stadium zodiac",
  "Chinese month",
  "Special dates",
  "Championship year and gap",
  "Championship zodiac",
  "Super Bowl edition",
];
const PROP_KEYS = [
  ["family", "Family"],
  ["jersey", "Jersey"],
  ["link", "Team link"],
  ["calendar", "Calendar"],
  ["lucky", "Lucky number"],
];

let draft = {
  market: "moneyline",
  league: "NFL",
  result: "pending",
  review: null,
  busy: "",
  error: "",
  legs: null,
};

function blankLeg() {
  return { market: "moneyline", pick: "", opponent: "", line: "", odds: "", team: "", dob: "", jersey: "" };
}

function slipLegs() {
  return draft.legs?.length ? draft.legs : [blankLeg()];
}

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const round2 = (n) => Math.round(n * 100) / 100;
const empty = () => ({
  v: 1,
  algo: ALGO,
  stamp: 0,
  tickets: [],
  football: null,
  formScale: null,
  groups: null,
  props: null,
  stats: { sides: 0, props: 0, unmatched: 0 },
});

function storage() {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* private mode */
  }
  return null;
}

export function loadState() {
  const box = storage();
  if (!box) return empty();
  try {
    const raw = JSON.parse(box.getItem(KEY) || "null");
    if (!raw || raw.v !== 1 || !Array.isArray(raw.tickets)) return empty();
    return { ...empty(), ...raw, tickets: raw.tickets };
  } catch {
    return empty();
  }
}

function writeState(state) {
  const box = storage();
  if (!box) return;
  const payload = JSON.stringify(state);
  try {
    box.setItem(KEY, payload);
  } catch {
    const slim = {
      ...state,
      tickets: state.tickets.map((t) => ({ ...t, image: "" })),
    };
    try {
      box.setItem(KEY, JSON.stringify(slim));
    } catch {
      /* ignore quota */
    }
  }
}

function reliability(agree, disagree) {
  return (agree + 1) / (agree + disagree + 2);
}
function scaleFromRel(rel) {
  return round2(clamp(0.3 + 1.4 * rel, 0.3, 1.7));
}

export function propTraits(s) {
  const hits = (s?.hits || []).join(" | ");
  const bonus = [...(s?.bonus || []), ...(s?.td?.notes || [])].join(" | ");
  const blob = `${hits} | ${bonus}`;
  return {
    family: /Family|3–6–9|1–5–7/.test(blob),
    jersey: /Jersey/.test(blob),
    link: /Friendly|Neutral|shared with/.test(blob),
    calendar: /Birthday|Personal day|Personal month|matches|exact|soulmate|↔/.test(hits),
    lucky: /Lucky/.test(blob),
  };
}

function loose(a, b) {
  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y || (y.length > 3 && (x.includes(y) || y.includes(x)))) return true;
  const last = (s) =>
    String(s || "")
      .toLowerCase()
      .split(/\s+/)
      .pop();
  const ax = last(a);
  const bx = last(b);
  return !!ax && ax.length > 3 && ax === bx;
}

function sideOf(g, pick) {
  if (loose(g.a, pick)) return "away";
  if (loose(g.b, pick)) return "home";
  return null;
}

const FRANCHISE = { arizonacoyotes: "Utah Hockey Club", coyotes: "Utah Hockey Club" };

function compact(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function findTeam(rows, name, league) {
  const n = compact(name);
  if (!n || n === "over" || n === "under") return null;
  const want = compact(FRANCHISE[n] || name);
  const pool = league ? rows.filter((t) => t.competition === league) : rows;
  const list = pool.length ? pool : rows;
  const exact = list.find((t) => [t.name, ...(t.aliases || [])].some((s) => compact(s) === want || compact(s) === n));
  if (exact) return exact.name;
  const sorted = [...list].sort((a, b) => b.name.length - a.name.length);
  for (const t of sorted) {
    if ([t.name, ...(t.aliases || [])].some((s) => compact(s).length > 5 && n.includes(compact(s)))) return t.name;
  }
  return null;
}

function splitSides(text) {
  const parts = String(text || "")
    .split(/\s+(?:@|at)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length === 2 ? parts : null;
}

function pairFrom(ticket, rows) {
  const league = ticket.league && ticket.league !== "All" ? ticket.league : "";
  if (ticket.market === "total") {
    const parts = splitSides(ticket.opponent) || splitSides(ticket.pick);
    if (!parts) return null;
    const away = findTeam(rows, parts[0], league);
    const home = findTeam(rows, parts[1], league);
    if (!away || !home) return null;
    return { a: away, b: home, homeKnown: true, total: true };
  }
  const pick = findTeam(rows, ticket.pick, league);
  if (!pick) return null;
  const at = splitSides(ticket.opponent);
  if (at) {
    const away = findTeam(rows, at[0], league);
    const home = findTeam(rows, at[1], league);
    if (away && home && (away === pick || home === pick)) return { a: away, b: home, homeKnown: true, total: false };
  }
  const opp = findTeam(rows, ticket.opponent, league);
  if (!opp || opp === pick) return null;
  return { a: pick, b: opp, homeKnown: false, total: false };
}

function sameClubs(g, a, b) {
  return (loose(g.a, a) && loose(g.b, b)) || (loose(g.a, b) && loose(g.b, a));
}

async function traitsFor(ticket) {
  if (ticket.market !== "player") return null;
  const dob = ticket.player?.dob || ticket.dob;
  if (!dob) return ticket.flags || null;
  const { signals, propDay } = await import("./props.mjs");
  const { tdRead } = await import("./touchdowns.mjs");
  const { team, digits } = await import("./model.mjs");
  const master = (n) => (n < 10 || [11, 22, 33].includes(n) ? n : master(digits(n)));
  const club = team(ticket.team || ticket.pick, ticket.league || "NFL");
  const teamLP = club?.date ? master(digits(club.date)) : 0;
  const s = signals(
    ticket.date,
    {
      dob,
      jersey: ticket.player?.jersey || ticket.jersey,
      lucky: ticket.lucky,
      name: ticket.pick,
    },
    teamLP === 2 ? 11 : teamLP,
    0,
  );
  if (!s) return null;
  if (/td|touchdown/i.test(`${ticket.line || ""} ${ticket.market}`)) {
    s.td = tdRead(s, propDay(ticket.date), s.links || []);
    s.hits = s.td.hits;
    s.bonus = s.td.notes;
  }
  return propTraits(s);
}

async function compute(tickets) {
  const footballAgree = Array(8).fill(0);
  const footballDis = Array(8).fill(0);
  const groupAgree = Array(24).fill(0);
  const groupDis = Array(24).fill(0);
  let formAgree = 0;
  let formDis = 0;
  let sides = 0;
  let unmatched = 0;
  let propN = 0;
  const propAgree = Object.fromEntries(PROP_KEYS.map(([k]) => [k, 0]));
  const propDis = Object.fromEntries(PROP_KEYS.map(([k]) => [k, 0]));
  const sideTickets = tickets.filter(
    (t) =>
      (t.market === "moneyline" || t.market === "spread" || t.market === "total") &&
      (t.result === "won" || t.result === "lost") &&
      t.date &&
      t.pick,
  );
  if (sideTickets.length) {
    const { inspect } = await import("./model.mjs");
    const { fixtures } = await import("./fixtures.mjs");
    const { library } = await import("./library.mjs");
    const rows = library.teams.filter((t) => t.kind === "team");
    const seenGame = new Map();
    const view = (game) => {
      const id = `${game.date}|${game.league}|${game.a}|${game.b}|${game.week || ""}`;
      if (seenGame.has(id)) return seenGame.get(id);
      let v = null;
      try {
        v = inspect(game);
      } catch {
        v = null;
      }
      seenGame.set(id, v);
      return v;
    };
    for (const t of sideTickets) {
      const pair = pairFrom(t, rows);
      if (!pair) {
        unmatched += 1;
        continue;
      }
      const league = t.league && t.league !== "All" ? t.league : "";
      let game = fixtures.find((row) => row.date === t.date && (!league || row.league === league) && sameClubs(row, pair.a, pair.b));
      let homeKnown = !!game;
      if (!game && league === "NFL") {
        const keyOf = (name) => rows.find((r) => r.competition === "NFL" && r.name === name)?.key;
        const ka = keyOf(pair.a);
        const kb = keyOf(pair.b);
        const row = (library.reg || []).find((g) => g.date === t.date && ka && kb && ((g.a === ka && g.b === kb) || (g.a === kb && g.b === ka)));
        if (row) {
          const nameOf = (key) => rows.find((r) => r.competition === "NFL" && r.key === key)?.name;
          game = { date: t.date, league: "NFL", a: nameOf(row.a), b: nameOf(row.b), week: row.w };
          homeKnown = true;
        }
      }
      if (!game) {
        const hist = (library.history || []).find((g) => g.date === t.date && (!league || g.league === league) && sameClubs(g, pair.a, pair.b));
        if (hist) {
          game = { date: hist.date, league: hist.league, a: hist.a, b: hist.b };
          homeKnown = true;
        }
      }
      if (!game) {
        game = { date: t.date, league: league || "NFL", a: pair.a, b: pair.b };
        homeKnown = pair.homeKnown;
      }
      const v = view(game);
      if (!v) {
        unmatched += 1;
        continue;
      }
      const w = t.market === "spread" ? 0.55 : t.market === "total" ? 0.45 : 1;
      if (t.market === "total") {
        const overHit = (String(t.pick).toLowerCase() === "over") === (t.result === "won");
        const y = overHit ? 1 : -1;
        let used = false;
        if (v.matched && v.totals) {
          for (let j = 0; j < 24; j++) {
            if (!v.matched[j]) continue;
            const energy = (v.totals[0][j] || 0) + (v.totals[1][j] || 0);
            if (!energy) continue;
            used = true;
            if (Math.sign(energy) === y) groupAgree[j] += w;
            else groupDis[j] += w;
          }
        }
        if (!used) unmatched += 1;
        else sides += 1;
        continue;
      }
      const where = sideOf(game, t.pick);
      if (!where) {
        unmatched += 1;
        continue;
      }
      const awayWon = (where === "away") === (t.result === "won");
      const y = awayWon ? 1 : -1;
      sides += 1;
      if (v.xs) {
        const xs = homeKnown ? v.xs : v.xs.map((x, i) => (i === 7 ? 0 : x));
        const z = xs.reduce((sum, x, i) => sum + x * BASE_FOOTBALL[i], 0);
        if (z) {
          if (Math.sign(z) === y) formAgree += w;
          else formDis += w;
        }
        if (game.league === "NFL") {
          for (let i = 0; i < 8; i++) {
            if (!homeKnown && i === 7) continue;
            const sign = Math.sign(xs[i] || 0);
            if (!sign) continue;
            const aimed = BASE_FOOTBALL[i] === 0 ? sign : Math.sign(xs[i] * BASE_FOOTBALL[i]);
            if (!aimed) continue;
            if (aimed === y) footballAgree[i] += w;
            else footballDis[i] += w;
          }
        }
      }
      if (v.matched && v.totals) {
        for (let j = 0; j < 24; j++) {
          if (!v.matched[j]) continue;
          const edge = (v.totals[0][j] || 0) - (v.totals[1][j] || 0);
          if (!edge) continue;
          if (Math.sign(edge) === y) groupAgree[j] += w;
          else groupDis[j] += w;
        }
      }
    }
  }
  for (const t of tickets) {
    if (t.market !== "player" || (t.result !== "won" && t.result !== "lost")) continue;
    const flags = (await traitsFor(t)) || t.flags;
    if (!flags) continue;
    propN += 1;
    const y = t.result === "won" ? 1 : -1;
    for (const [k] of PROP_KEYS) {
      if (!flags[k]) continue;
      if (y > 0) propAgree[k] += 1;
      else propDis[k] += 1;
    }
  }
  let football = null;
  if (footballAgree.some((n, i) => n + footballDis[i] >= 0.4)) {
    football = BASE_FOOTBALL.map((b, i) => {
      const seen = footballAgree[i] + footballDis[i];
      if (seen < 0.4) return b;
      const rel = reliability(footballAgree[i], footballDis[i]);
      if (b === 0) return seen < 2 ? 0 : round2((rel - 0.5) * 1.1);
      return round2(clamp(b * scaleFromRel(rel), i === 7 ? -1.2 : -2.5, i === 7 ? 1.6 : 4));
    });
    if (football.every((v, i) => Math.abs(v - BASE_FOOTBALL[i]) < 0.02)) football = null;
  }
  let formScale = null;
  if (formAgree + formDis >= 0.4) {
    const scaled = round2(clamp(scaleFromRel(reliability(formAgree, formDis)) * 0.85 + 0.15, 0.45, 1.65));
    if (Math.abs(scaled - 1) >= 0.03) formScale = scaled;
  }
  let groups = null;
  if (groupAgree.some((n, i) => n + groupDis[i] >= 0.4)) {
    groups = groupAgree.map((n, j) => {
      const seen = n + groupDis[j];
      if (seen < 0.4) return 1;
      return scaleFromRel(reliability(n, groupDis[j]));
    });
    if (groups.every((v) => Math.abs(v - 1) < 0.03)) groups = null;
  }
  let props = null;
  if (propN) {
    props = Object.fromEntries(
      PROP_KEYS.map(([k]) => {
        const seen = propAgree[k] + propDis[k];
        if (!seen) return [k, 1];
        return [k, scaleFromRel(reliability(propAgree[k], propDis[k]))];
      }),
    );
    if (Object.values(props).every((v) => Math.abs(v - 1) < 0.03)) props = null;
  }
  return {
    football,
    formScale,
    groups,
    props,
    stats: { sides, props: propN, unmatched },
  };
}

export async function saveTickets(tickets) {
  const trained = await compute(tickets);
  const next = {
    ...empty(),
    tickets,
    ...trained,
    algo: ALGO,
    stamp: Date.now(),
  };
  writeState(next);
  return next;
}

export async function ensureTrained() {
  const s = loadState();
  const settled = s.tickets.some((t) => t.result === "won" || t.result === "lost");
  if (!settled) return false;
  if (s.algo === ALGO && s.stamp) return false;
  await saveTickets(s.tickets);
  return true;
}

export async function ensureImported() {
  const box = storage();
  let seen = [];
  try {
    seen = JSON.parse(box?.getItem(SEEN) || "[]");
  } catch {
    seen = [];
  }
  const seenSet = new Set(seen);
  const { slips } = await import("./imported-slips.mjs");
  const state = loadState();
  const next = state.tickets.slice();
  let changed = false;
  for (const slip of slips) {
    const idx = next.findIndex((t) => t.id === slip.id || t.importId === slip.importId);
    if (idx >= 0) {
      if ((next[idx].importRev || 0) < (slip.importRev || 1)) {
        next[idx] = { ...next[idx], ...slip, id: slip.id };
        changed = true;
      }
      continue;
    }
    if (seenSet.has(slip.importId)) continue;
    next.unshift(slip);
    seenSet.add(slip.importId);
    changed = true;
  }
  if (!changed) return false;
  await saveTickets(next.slice(0, 400));
  try {
    box?.setItem(SEEN, JSON.stringify([...seenSet]));
  } catch {
    /* ignore */
  }
  return true;
}

function usable(list, base) {
  return Array.isArray(list) && list.length === base.length ? list : null;
}

export function learnedFootball() {
  try {
    return usable(loadState().football, BASE_FOOTBALL);
  } catch {
    return null;
  }
}
export function learnedFormScale() {
  try {
    const n = loadState().formScale;
    return typeof n === "number" && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
export function learnedGroupMult() {
  try {
    const g = loadState().groups;
    return Array.isArray(g) && g.length === 24 ? g : null;
  } catch {
    return null;
  }
}
function propTable() {
  try {
    const p = loadState().props;
    if (!p || typeof p !== "object") return null;
    return p;
  } catch {
    return null;
  }
}

export function learnSummary() {
  const s = loadState();
  const sides = s.stats?.sides || 0;
  const props = s.stats?.props || 0;
  if (!sides && !props) return null;
  return {
    sides,
    props,
    unmatched: s.stats?.unmatched || 0,
    football: learnedFootball(),
    formScale: learnedFormScale(),
    groups: learnedGroupMult(),
    propW: propTable(),
    changed: !!(learnedFootball() || learnedFormScale() || learnedGroupMult() || propTable()),
  };
}

export function scaleProp(s) {
  const w = propTable();
  if (!w) return { points: s.points, drop: false, tag: "" };
  const traits = propTraits(s);
  let m = 1;
  let used = 0;
  for (const [k] of PROP_KEYS) {
    const factor = Number(w[k]);
    if (!traits[k] || !Number.isFinite(factor)) continue;
    m *= factor;
    used += 1;
  }
  if (!used) return { points: s.points, drop: false, tag: "" };
  return {
    points: Math.max(1, Math.round((s.points || 1) * m)),
    drop: m < 0.58 && (s.layers || 0) < 3 && !s.td?.priority,
    tag: m >= 1.12 ? "Learned up" : m <= 0.82 ? "Learned down" : "",
  };
}

function uid() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function toDecimal(odds) {
  const raw = String(odds || "").trim();
  if (!raw) return null;
  const n = Number(raw.replace(/[^\d.+-]/g, ""));
  if (!Number.isFinite(n) || !n) return null;
  if (raw.includes(".") && n > 1 && n < 30 && !raw.startsWith("+")) return n;
  if (n >= 100) return 1 + n / 100;
  if (n <= -100) return 1 + 100 / Math.abs(n);
  return null;
}

function money(n) {
  const sign = n < 0 ? "-" : "";
  return `${sign}$${Math.abs(n).toFixed(2)}`;
}

function profit(tickets) {
  let staked = 0;
  let back = 0;
  let n = 0;
  for (const t of tickets) {
    const stake = Number(t.stake);
    if (!stake || stake <= 0) continue;
    if (t.result === "pending") continue;
    const payout = Number(t.payout);
    if (t.result === "won" && payout > 0) {
      n += 1;
      staked += stake;
      back += payout;
      continue;
    }
    if (t.result === "lost") {
      n += 1;
      staked += stake;
      continue;
    }
    const dec = toDecimal(t.odds);
    if (!dec) continue;
    n += 1;
    staked += stake;
    if (t.result === "push") back += stake;
    else if (t.result === "won") back += stake * dec;
  }
  return n ? { net: back - staked, n } : null;
}

async function thumb(file) {
  const bmp = await createImageBitmap(file);
  const max = 280;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.55));
  if (!blob || blob.size > 48000) return "";
  return await blobToData(blob);
}

function blobToData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(blob);
  });
}

async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const max = 1400;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  if (!blob) throw new Error("empty");
  return blobToData(blob);
}

function cleanLeg(raw, fallbackDate, fallbackLeague) {
  const markets = ["moneyline", "spread", "total", "player"];
  let market = String(raw.market || "").toLowerCase();
  if (!markets.includes(market)) {
    if (/player|td|prop|yards|points|rebounds|assists/i.test(`${raw.market} ${raw.line}`)) market = "player";
    else if (/spread|handicap/i.test(`${raw.market} ${raw.line}`)) market = "spread";
    else if (/total|over|under/i.test(`${raw.market} ${raw.pick}`)) market = "total";
    else market = "moneyline";
  }
  const leagues = ["NFL", "NBA", "NHL", "MLB", "Soccer", "UFC"];
  let league = String(raw.sport || raw.league || fallbackLeague || "NFL");
  const found = leagues.find((k) => k.toLowerCase() === league.toLowerCase());
  league = found || (leagues.includes(fallbackLeague) ? fallbackLeague : "NFL");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw.date || "") ? raw.date : fallbackDate;
  const pick = String(raw.pick || raw.player?.name || "").trim().slice(0, 80);
  if (!pick) return null;
  return {
    id: uid(),
    created: Date.now(),
    date,
    league,
    market,
    pick,
    team: String(raw.team || (market === "player" ? "" : "")).slice(0, 80),
    opponent: String(raw.opponent || "").trim().slice(0, 80),
    line: String(raw.line || "").trim().slice(0, 40),
    odds: String(raw.odds || "").trim().slice(0, 16),
    stake: String(raw.stake || "").trim().slice(0, 12),
    result: "pending",
    book: String(raw.book || "").slice(0, 40),
    image: "",
    player:
      market === "player"
        ? {
            dob: /^\d{4}-\d{2}-\d{2}$/.test(raw.player?.dob || "") ? raw.player.dob : "",
            jersey: String(raw.player?.jersey || raw.jersey || "").replace(/[^\d]/g, "").slice(0, 3),
          }
        : null,
    source: raw.source || "manual",
    lucky: raw.lucky,
  };
}

function recordLine(tickets) {
  const graded = tickets.filter((t) => t.result === "won" || t.result === "lost" || t.result === "push");
  const wins = graded.filter((t) => t.result === "won").length;
  const losses = graded.filter((t) => t.result === "lost").length;
  const pushes = graded.filter((t) => t.result === "push").length;
  const pending = tickets.length - graded.length;
  const bits = [
    graded.length ? `${wins}-${losses}${pushes ? `-${pushes}` : ""}` : "No graded bets",
    pending ? `${pending} pending` : "",
  ].filter(Boolean);
  const pnl = profit(tickets);
  if (pnl) bits.push(`${money(pnl.net)} on ${pnl.n} staked`);
  return bits.join(" · ");
}

function factorRows(summary) {
  const rows = [];
  if (summary?.football) {
    summary.football.forEach((v, i) => {
      if (Math.abs(v - BASE_FOOTBALL[i]) < 0.02) return;
      rows.push({ label: FOOT_FACTORS[i], from: BASE_FOOTBALL[i], to: v });
    });
  }
  if (summary?.formScale) rows.push({ label: "Football form mix", from: 1, to: summary.formScale });
  if (summary?.groups) {
    summary.groups.forEach((v, i) => {
      if (Math.abs(v - 1) < 0.03) return;
      rows.push({ label: GROUP_NAMES[i], from: 1, to: v });
    });
  }
  if (summary?.propW) {
    for (const [k, label] of PROP_KEYS) {
      const v = summary.propW[k];
      if (typeof v === "number" && Math.abs(v - 1) >= 0.03) rows.push({ label: `${label} props`, from: 1, to: v });
    }
  }
  return rows.slice(0, 12);
}

function bar(row) {
  const width = clamp(Math.abs(row.to) / 2.2, 0.08, 1) * 100;
  const dir = row.to > row.from ? "up" : "down";
  return `<div class="bar"><span>${e(row.label)}</span><div class="track"><span style="width:${width.toFixed(1)}%"></span></div><b class="${dir}">${e(String(row.from))} → ${e(String(row.to))}</b></div>`;
}

function ticketCard(t) {
  const when = t.date ? fmt(t.date, { month: "short", day: "numeric" }) : "No date";
  const market = { moneyline: "Moneyline", spread: "Spread", total: "Total", player: "Player prop" }[t.market] || t.market;
  const bits = [t.league, market, t.line, t.opponent && `vs ${t.opponent}`, t.odds && t.odds, t.stake && `$${t.stake}`, t.book]
    .filter(Boolean)
    .join(" · ");
  const pills = ["pending", "won", "lost", "push"]
    .map(
      (r) =>
        `<button type="button" data-result="${r}" data-id="${e(t.id)}" aria-pressed="${t.result === r}">${r === "pending" ? "Pending" : r[0].toUpperCase() + r.slice(1)}</button>`,
    )
    .join("");
  return `<article class="leg slip">
    <div class="slipmain">${t.image ? `<img class="slipimg" alt="" src="${e(t.image)}">` : ""}<div><b>${e(t.pick)}</b><p>${e(when)} · ${e(bits)}</p></div></div>
    <div class="pills">${pills}<button type="button" data-del="${e(t.id)}">Remove</button></div>
  </article>`;
}

function reviewCard(leg, i) {
  return `<div class="leg">
    <div><b>${e(leg.pick)}</b><p>${e(leg.league)} · ${e(leg.market)}${leg.line ? ` · ${e(leg.line)}` : ""}${leg.opponent ? ` · vs ${e(leg.opponent)}` : ""}${leg.odds ? ` · ${e(leg.odds)}` : ""}</p></div>
    <button type="button" data-drop-leg="${i}">Drop</button>
  </div>`;
}

function slatePicks(ctx) {
  const league = draft.league || ctx.league;
  const games = (ctx.games || []).filter((g) => !league || league === "All" || g.league === league).slice(0, 8);
  if (!games.length) return `<p class="scope">No games on this date. Type the teams in the leg.</p>`;
  return games
    .map(
      (g, i) =>
        `<div class="matchpick"><button type="button" data-side="a" data-gi="${i}">${e(g.a)}</button><span>@</span><button type="button" data-side="b" data-gi="${i}">${e(g.b)}</button></div>`,
    )
    .join("");
}

function legFields(leg, i, count) {
  const markets = [
    ["moneyline", "Moneyline"],
    ["spread", "Spread"],
    ["total", "Total"],
    ["player", "Player prop"],
  ];
  const cls = [leg.market === "player" ? "player" : "", leg.market === "total" ? "total" : ""].filter(Boolean).join(" ");
  const ph = leg.market === "player" ? "Player name" : leg.market === "total" ? "Over or Under" : "Type a team";
  return `<div class="legrow ${cls}" data-leg="${i}">
    <div class="leghead"><b>Leg ${i + 1}</b>${count > 1 ? `<button type="button" data-remove-leg="${i}">Remove</button>` : ""}</div>
    <label>Bet<select name="market">${markets.map(([v, l]) => `<option value="${v}" ${leg.market === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label>Odds<input name="odds" maxlength="16" placeholder="-110" value="${e(leg.odds || "")}"></label>
    <label class="wide">Team or pick<input name="pick" maxlength="80" placeholder="${ph}" list="teamList" value="${e(leg.pick || "")}"></label>
    <label class="opp">Opponent<input name="opponent" maxlength="80" placeholder="Other team" list="teamList" value="${e(leg.opponent || "")}"></label>
    <label>Line<input name="line" maxlength="40" placeholder="-3.5, o47.5, Anytime TD" value="${e(leg.line || "")}"></label>
    <div class="propbits">
      <label>Player's team<input name="team" maxlength="80" list="teamList" placeholder="Type the team" value="${e(leg.team || "")}"></label>
      <label>Jersey<input name="jersey" inputmode="numeric" maxlength="3" placeholder="Optional" value="${e(leg.jersey || "")}"></label>
      <label class="wide">Birthdate<input name="dob" type="date" value="${e(leg.dob || "")}"></label>
    </div>
  </div>`;
}

function view(ctx) {
  if (!draft.leagueLock && ctx.league && ctx.league !== "All") draft.league = ctx.league;
  const state = loadState();
  const q = (ctx.query || "").trim().toLowerCase();
  const tickets = state.tickets.filter((t) => {
    if (!q) return true;
    return [t.pick, t.opponent, t.team, t.line, t.league, t.market, t.book].join(" ").toLowerCase().includes(q);
  });
  const shifts = `<p class="scope">Point differential, rest, and home field stay outside this score. They can be read next to it. They do not pick the side.</p>`;
  const review = draft.review?.length
    ? `<div class="panel"><h3>Legs read from the slip${draft.review.length > 1 ? "s" : ""}</h3><p class="scope">Check them, drop a miss, then add. Birthdates are not guessed from a photo. Add those on a player leg if you want prop codes to learn.</p>${draft.review.map(reviewCard).join("")}<button type="button" id="addLegs">Add these legs</button></div>`
    : "";
  return `<section class="ticketlab">
    <div class="propguide"><b>Ticket lab</b><p>Slips stay here as a record of what you bet and how it finished. They are not turned into numeric weights. The lean on the board is the founding numbers, the Universal Day, the Chinese year, and the team name.</p></div>
    <div class="grid">
      <article class="panel manual">
        <h3>Build a slip</h3>
        <form id="labForm">
          <label>Date<input name="date" type="date" required value="${e(draft.date || ctx.day)}"></label>
          <label>League<select name="league" id="leagueSel">${["NFL", "NBA", "NHL", "MLB", "Soccer", "UFC"].map((k) => `<option ${draft.league === k ? "selected" : ""}>${k}</option>`).join("")}</select></label>
          <label>Result<select name="result">${["pending", "won", "lost", "push"].map((r) => `<option value="${r}" ${draft.result === r ? "selected" : ""}>${r[0].toUpperCase() + r.slice(1)}</option>`).join("")}</select></label>
          <label>Stake<input name="stake" inputmode="decimal" maxlength="12" placeholder="25" value="${e(draft.stake || "")}"></label>
          <div class="wide slate">
            <p>Today's board. Tap a side to fill a leg, or type any team below.</p>
            <div class="matchpicks">${slatePicks(ctx)}</div>
          </div>
          ${slipLegs().map((leg, i, all) => legFields(leg, i, all.length)).join("")}
          <button type="button" id="addLeg" class="wide ghostbtn">Add another leg</button>
          <button type="submit" class="wide">Save slip</button>
          <datalist id="teamList"></datalist>
        </form>
        <p class="scope">Jersey and birthdate only show on a player prop. A straight bet is just the team, the line, and the odds.</p>
      </article>
      <article class="panel">
        <h3>Add from a photo</h3>
        <label class="drop ${draft.busy ? "hot" : ""}" id="drop">
          <input id="slip" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden>
          <b>${draft.busy ? e(draft.busy) : "Drop ticket photos or tap to choose (multiple OK)"}</b>
          <p>JPG or PNG. Every photo is read on this device, including parlays and several slips at once.</p>
        </label>
        ${draft.error ? `<p class="scope">${e(draft.error)}</p>` : ""}
        <p class="scope">You can also train on the scored ticket already saved in this build.</p>
        <button type="button" id="seedArchive">Train on the Dec 20–21 ticket</button>
        ${state.tickets.length ? `<button type="button" id="resetLab" class="ghost">Reset learning</button>` : ""}
      </article>
    </div>
    ${review}
    <article class="panel">
      <h3>Record</h3>
      <p class="scope">${e(recordLine(state.tickets))}</p>
      ${shifts}
    </article>
    <h3 class="labcount">${tickets.length} ticket${tickets.length === 1 ? "" : "s"}</h3>
    ${tickets.length ? tickets.map(ticketCard).join("") : `<p class="propempty">No tickets on this filter.</p>`}
  </section>`;
}

function syncSlip(form) {
  if (!form) return draft;
  const get = (k) => String(new FormData(form).get(k) || "").trim();
  draft.date = get("date");
  draft.league = get("league") || draft.league || "NFL";
  draft.result = get("result") || "pending";
  draft.stake = get("stake");
  draft.legs = [...form.querySelectorAll(".legrow")].map((row) => {
    const v = (n) => String(row.querySelector(`[name="${n}"]`)?.value || "").trim();
    return {
      market: v("market") || "moneyline",
      pick: v("pick"),
      opponent: v("opponent"),
      line: v("line"),
      odds: v("odds"),
      team: v("team"),
      dob: v("dob"),
      jersey: v("jersey"),
    };
  });
  if (!draft.legs.length) draft.legs = [blankLeg()];
  return draft;
}

async function mutate(fn, ctx) {
  const state = loadState();
  const tickets = fn(state.tickets.slice());
  await saveTickets(tickets);
  ctx.refresh();
}

export function renderLab(host, ctx) {
  if (!host) return;
  host.innerHTML = view(ctx);
  const form = host.querySelector("#labForm");
  form?.addEventListener("input", () => syncSlip(form));
  form?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const d = syncSlip(form);
    const made = [];
    for (const row of d.legs) {
      if (!row.pick) continue;
      const leg = cleanLeg(
        { ...row, player: { dob: row.dob, jersey: row.jersey }, stake: made.length ? "" : d.stake, source: "manual" },
        d.date || ctx.day,
        d.league,
      );
      if (!leg) continue;
      leg.result = ["pending", "won", "lost", "push"].includes(d.result) ? d.result : "pending";
      made.push(leg);
    }
    if (!made.length) {
      draft.error = "Type a team or player on at least one leg.";
      renderLab(host, ctx);
      return;
    }
    draft.error = "";
    draft.legs = [blankLeg()];
    draft.stake = "";
    await mutate((tickets) => [...made, ...tickets].slice(0, 200), ctx);
  });
  const leagueSel = host.querySelector("#leagueSel");
  const teamList = host.querySelector("#teamList");
  form?.querySelectorAll(".legrow").forEach((row) => {
    const market = row.querySelector('[name="market"]');
    const paint = () => {
      const value = market?.value || "moneyline";
      row.classList.toggle("player", value === "player");
      row.classList.toggle("total", value === "total");
      const pick = row.querySelector('[name="pick"]');
      if (pick) pick.placeholder = value === "player" ? "Player name" : value === "total" ? "Over or Under" : "Type a team";
    };
    market?.addEventListener("change", paint);
  });
  const fillTeams = async () => {
    if (!teamList) return;
    const league = leagueSel?.value || "NFL";
    try {
      const { library } = await import("./library.mjs");
      const map = { Soccer: ["Soccer", "MLS", "Premier League", "La Liga", "Bundesliga", "Serie A", "Ligue 1"], UFC: ["UFC", "International"] };
      const wanted = map[league] || [league];
      const names = (library.teams || [])
        .filter((t) => t.kind === "team" && wanted.includes(t.competition))
        .map((t) => t.name)
        .filter(Boolean)
        .sort();
      teamList.innerHTML = names.map((n) => `<option value="${e(n)}">`).join("");
    } catch {
      /* ignore */
    }
  };
  leagueSel?.addEventListener("change", () => {
    syncSlip(form);
    draft.leagueLock = true;
    renderLab(host, ctx);
  });
  fillTeams();
  host.querySelector("#addLeg")?.addEventListener("click", () => {
    syncSlip(form);
    draft.legs = [...(draft.legs || [blankLeg()]), blankLeg()];
    renderLab(host, ctx);
  });
  host.querySelectorAll("[data-remove-leg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      syncSlip(form);
      const i = Number(btn.getAttribute("data-remove-leg"));
      draft.legs = (draft.legs || []).filter((_, idx) => idx !== i);
      if (!draft.legs.length) draft.legs = [blankLeg()];
      renderLab(host, ctx);
    });
  });
  const slate = (ctx.games || []).filter((g) => !draft.league || draft.league === "All" || g.league === draft.league).slice(0, 8);
  host.querySelectorAll("[data-side]").forEach((btn) => {
    btn.addEventListener("click", () => {
      syncSlip(form);
      const game = slate[Number(btn.getAttribute("data-gi"))];
      if (!game) return;
      const pick = btn.getAttribute("data-side") === "a" ? game.a : game.b;
      const opponent = btn.getAttribute("data-side") === "a" ? game.b : game.a;
      const legs = draft.legs?.length ? draft.legs : [blankLeg()];
      const open = [...legs].reverse().find((leg) => !leg.pick);
      if (open) {
        open.pick = pick;
        if (!open.opponent) open.opponent = opponent;
        if (open.market === "total") open.market = "moneyline";
      } else legs.push({ ...blankLeg(), pick, opponent });
      draft.legs = legs;
      if (game.league) {
        draft.league = game.league;
        draft.leagueLock = true;
      }
      renderLab(host, ctx);
    });
  });
  host.querySelector("#addLegs")?.addEventListener("click", async () => {
    const legs = draft.review || [];
    draft.review = null;
    if (!legs.length) return;
    await mutate((tickets) => [...legs, ...tickets].slice(0, 200), ctx);
  });
  host.querySelectorAll("[data-drop-leg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.getAttribute("data-drop-leg"));
      draft.review = (draft.review || []).filter((_, idx) => idx !== i);
      renderLab(host, ctx);
    });
  });
  host.querySelectorAll("[data-result]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      const result = btn.getAttribute("data-result");
      await mutate(
        (tickets) => tickets.map((t) => (t.id === id ? { ...t, result } : t)),
        ctx,
      );
    });
  });
  host.querySelectorAll("[data-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-del");
      await mutate((tickets) => tickets.filter((t) => t.id !== id), ctx);
    });
  });
  host.querySelector("#resetLab")?.addEventListener("click", async () => {
    draft.review = null;
    await saveTickets([]);
    ctx.refresh();
  });
  host.querySelector("#seedArchive")?.addEventListener("click", async () => {
    const { receipts } = await import("./ticket-data.mjs");
    const existing = new Set(loadState().tickets.map((t) => t.archiveId).filter(Boolean));
    const legs = [];
    for (const [date, items] of Object.entries(receipts)) {
      for (const item of items) {
        const archiveId = `${date}:${item.kind}:${item.name || item.team}`;
        if (existing.has(archiveId)) continue;
        if (item.kind === "ML") {
          const [a, b] = String(item.score || "").split("-").map(Number);
          const result = a > b ? "won" : a < b ? "lost" : "push";
          const leg = cleanLeg(
            {
              date,
              sport: item.league || "NBA",
              market: "moneyline",
              pick: item.team,
              opponent: item.opponent,
              source: "archive",
            },
            date,
            item.league || "NBA",
          );
          if (!leg) continue;
          leg.result = result;
          leg.archiveId = archiveId;
          legs.push(leg);
        } else if (item.kind === "TD") {
          const leg = cleanLeg(
            {
              date,
              sport: "NFL",
              market: "player",
              pick: item.name,
              team: item.team,
              opponent: item.opponent,
              line: "Anytime TD",
              jersey: item.jersey,
              player: { dob: item.dob, jersey: item.jersey },
              lucky: item.lucky,
              source: "archive",
            },
            date,
            "NFL",
          );
          if (!leg) continue;
          leg.result = item.status === "scored" ? "won" : "pending";
          leg.archiveId = archiveId;
          legs.push(leg);
        }
      }
    }
    if (!legs.length) {
      draft.error = "Those archived legs are already in the lab.";
      renderLab(host, ctx);
      return;
    }
    await mutate((tickets) => [...legs, ...tickets].slice(0, 200), ctx);
  });

let ocrWorker;
async function readImageLocally(file) {
  try {
    if (!ocrWorker) {
      const mod = await import("https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js");
      const api = mod.createWorker ? mod : mod.default;
      if (!api?.createWorker) throw new Error("Photo reader failed to load");
      ocrWorker = await api.createWorker("eng");
    }
    const { data } = await ocrWorker.recognize(file);
    return data.text || "";
  } catch (err) {
    ocrWorker = null;
    throw err;
  }
}

async function legsFromPhoto(file, ctx) {
  const image = await shrink(file);
  let body = {};
  try {
    const res = await fetch(api("/api/read-ticket"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image }),
    });
    body = await res.json().catch(() => ({}));
  } catch {
    body = {};
  }
  const small = await thumb(file).catch(() => "");
  const pack = (rows, book) =>
    (rows || [])
      .map((leg) => cleanLeg({ ...leg, book, source: "image" }, ctx.day, ctx.league))
      .filter(Boolean)
      .map((leg) => ({ ...leg, image: small }));
  if (body.ok && body.legs?.length) return pack(body.legs, body.book);
  const { readSlipText } = await import("./slip-parse.mjs");
  const parsed = await readSlipText(await readImageLocally(file));
  const legs = pack(parsed.legs, parsed.book);
  if (!legs.length) throw new Error("No bets were readable on that photo. Type the slip in by hand.");
  return legs;
}

  const input = host.querySelector("#slip");
  const drop = host.querySelector("#drop");
  const takeFiles = async (files) => {
    const list = Array.from(files || []).filter((f) => /^image\/(jpeg|png|webp|gif)$/.test(f.type));
    if (!list.length) {
      draft.error = "Use a JPG, PNG, or WebP photo of the slip.";
      renderLab(host, ctx);
      return;
    }
    draft.busy = `Reading ${list.length} slip${list.length > 1 ? "s" : ""}…`;
    draft.error = "";
    draft.review = null;
    renderLab(host, ctx);
    const allLegs = [];
    const errors = [];
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      try {
        draft.busy = `Reading slip ${i + 1} of ${list.length}…`;
        const label = document.querySelector("#drop b");
        if (label) label.textContent = draft.busy;
        allLegs.push(...(await legsFromPhoto(file, ctx)));
      } catch (err) {
        errors.push(err?.message || "Could not read one slip.");
      }
    }
    draft.busy = "";
    if (allLegs.length) {
      draft.review = allLegs;
      draft.error = errors.length ? `Read ${allLegs.length} legs. Some slips failed: ${errors[0]}` : "";
    } else {
      draft.error = errors[0] || "No bets were readable. Type the slip in by hand.";
    }
    renderLab(document.getElementById("cards") || host, ctx);
  };
  input?.addEventListener("change", () => {
    const files = input.files;
    takeFiles(files);
    input.value = "";
  });
  drop?.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    drop.classList.add("hot");
  });
  drop?.addEventListener("dragleave", () => drop.classList.remove("hot"));
  drop?.addEventListener("drop", (ev) => {
    ev.preventDefault();
    drop.classList.remove("hot");
    takeFiles(ev.dataTransfer?.files);
  });

  const slot = host.querySelector("#shifts");
  if (slot && learnSummary()?.changed) {
    previewShift(ctx.games || [])
      .then((rows) => {
        if (!slot.isConnected) return;
        slot.innerHTML = rows.length
          ? rows
              .map(
                (row) =>
                  `<div class="leg"><div><b>${e(row.away)} @ ${e(row.home)}</b><p>${e(row.league)} · Original ${e(row.base)} · Learned ${e(row.live)}</p></div><b class="tag">${row.base === row.live ? "Same" : "Moved"}</b></div>`,
              )
              .join("")
          : `<p class="scope">No leans on this date move far enough to flip. Prop order and factor weight still follow the graded tickets.</p>`;
      })
      .catch(() => {
        if (slot.isConnected) slot.innerHTML = `<p class="scope">Could not rescore this slate.</p>`;
      });
  }
}

async function previewShift(games) {
  if (!learnSummary()?.changed) return [];
  const { inspect, selected, baseline } = await import("./model.mjs");
  const rows = [];
  for (const g of games.slice(0, 40)) {
    let v;
    try {
      v = inspect(g);
    } catch {
      continue;
    }
    const live = selected(v);
    const base = baseline(v);
    const name = (c) => (c?.winner ? v.sides[c.winner === 1 ? 0 : 1].name : "Pass");
    const liveName = name(live);
    const baseName = name(base);
    if (liveName === baseName && liveName === "Pass") continue;
    rows.push({
      away: g.a,
      home: g.b,
      league: g.league,
      base: baseName,
      live: liveName,
      moved: liveName !== baseName,
    });
  }
  return rows.sort((a, b) => Number(b.moved) - Number(a.moved)).slice(0, 8);
}

export function labStatus() {
  const summary = learnSummary();
  if (!summary) return "";
  return summary.changed ? "Learned model" : "Tickets saved";
}
