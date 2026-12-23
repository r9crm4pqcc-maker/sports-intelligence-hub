import { useState } from "react";
import { useOverrides, setOverride, clearOverride, entityKey } from "@/lib/date-overrides";
import { readEntity, gameEnergies, show, monthName, sideScore, gematriaOf, gematriaRiddles, gematriaTargets, dayOfYearInfo, type CycleRead, type Tri } from "@/lib/full-decode";
import { findSportsCatalogRecord } from "@/lib/sports-catalog";
import { learningActive } from "@/lib/sports-learning";
import { recordVibrations } from "@/lib/sports-record-vibrations";
import { learnedColorLabel, teamLogoColorCodeLabel } from "@/lib/sports-color-code";
import { sportsNameReading } from "@/lib/sports-name-reading";
import { SPORTS_DAY_MOOD, OFFICIATING_UNCERTAINTY } from "@/lib/sports-layer-policy";

export interface DecodeEntity { kind: "team" | "player" | "city" | "stadium"; side: "home" | "away" | "venue"; name: string; unavailable?: boolean; role?: string; date?: Tri; dateSourceUrl?: string; lineupSourceUrl?: string; lineupSourceUpdated?: string; jersey?: string; record?: string; streak?: string; h2h?: string; homeRecord?: string; awayRecord?: string; colors?: string[] }

const fmtDate = (t: Tri) => `${monthName(t[1])} ${t[2]}, ${t[0]}`;
export const parseDob = (s?: string): Tri | undefined => { const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? [+m[1], +m[2], +m[3]] : undefined; };
const verifiedSourceUrl = (value?: string) => {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
};

export function decodeEntityLines(e: DecodeEntity, r: CycleRead | null): string[] {
  const unknown="not available — verified birth / founding date required";
  const value=(read:(r:CycleRead)=>string | number)=>r ? read(r) : unknown;
  const out: string[] = [];
  out.push(`${e.kind === "player" ? "Born" : "Founding Date"}: ${value(r=>fmtDate(r.date))}`);
  out.push(`Life Path: ${value(r=>show(r.lp))}`, `Secondary Energy: ${value(r=>show(r.secondary))}`,
    `Personal Year: ${value(r=>show(r.py))}`, `Personal Month: ${value(r=>show(r.pm))}`,
    `Personal Day: ${value(r=>show(r.pd))}`,
    `Personal Week: ${value(r=>show(r.pw))}`,
    `Personal Hour: ${value(r => r.hourKnown ? `${r.ph[0]} → ${r.ph[1]} → ${r.ph[2]}` : "not available — venue kickoff hour required")}`,
    `Chinese Year: ${value(r=>r.yearP)}`, `Chinese Month: ${value(r=>r.monthP)}`,
    `Lucky Number: ${value(r=>r.lucky)}`);
  if (e.kind === "player") out.push(`Jersey Number: ${e.jersey ?? (/owner|coach|manager|staff/.test(e.role || "") ? "not applicable" : "not available from verified roster")}`);
  if (e.kind === "team") {
    out.push(`Team Colors: ${e.colors?.map(color=>`${color} (${learnedColorLabel(color)})`).join(", ") || "not available"}`,
      `Combined Logo Color Code: ${teamLogoColorCodeLabel(e.colors ?? [])}`);
  }
  for (const [label,key] of [["Fatal Attraction Dates","fatal"],["Challenging Dates","challenging"],["Soulmate Dates","soulmate"],["Beneficial Dates","beneficial"]] as const)
    out.push(`${label}: ${value(r=>r.matrix[key].join(", ") || "none")}`);
  r?.matrix.today.forEach(t=>out.push(`⚡ Game Date: ${t}`));
  return out;
}

export function computeFullDecode(raw: DecodeEntity[], game: Tri, kickoffHour: number | null, ov: Record<string, { date?: string; jersey?: string }> = {}, gameStartTime?: string, venueTimeZone?: string | null, candidateMethod = false) {
  const entities = raw.map(e => {
    if (learningActive()) {
      const record = findSportsCatalogRecord(e.kind === "player" ? "person" : e.kind, e.name);
      if (record) return { ...e, date: parseDob(record.date || undefined) ?? e.date, jersey: record.jersey || e.jersey, edited: !!record.edited || record.source === "user" };
    }
    const o = ov[entityKey(e.kind, e.name)];
    return o ? { ...e, date: parseDob(o.date) ?? e.date, jersey: o.jersey || e.jersey, edited: true } : e;
  });
  const ge = gameEnergies(game, kickoffHour, gameStartTime, venueTimeZone);
  const reads = entities.map(e => ({ e, r: e.date ? readEntity(e.date, game, kickoffHour, e.kind === "team", candidateMethod) : null }));
  // Full Decode is an explanation, never a second scorer that reintroduces retired factors.
  const home = 0, away = 0;
  return { ge, reads, home, away };
}

export function FullDecode({ title, data, homeName, awayName, verdict, editable = true, part = "all", headToHead, partThreeTitle }: { title: string; data: ReturnType<typeof computeFullDecode>; homeName: string; awayName: string; verdict: string; editable?: boolean; part?: "all" | "game" | DecodeEntity["kind"]; headToHead?: { allTime?: string; season?: string }; partThreeTitle?: string }) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"team" | "player" | "place" | "more">("team");
  const { ge, reads } = data;
  const gameLines = [`Universal Day: ${show(ge.lp)}`, `Secondary Energy: ${show(ge.secondary)}`,
    `Universal Month: ${show(ge.universalMonth)}`, `Universal Year: ${show(ge.universalYear)}`,
    `Chinese Year: ${ge.yearP}`, `Chinese Month: ${ge.monthP}`,
    `Lunar Cycle: ${ge.moon.label || "not calculated"}`];

  // Gematria riddle targets (day of year + common endpoints)
  const gameTri = reads[0]?.r?.gameDate;
  const targets = gameTri
    ? gematriaTargets(gameTri[0], gameTri[1], gameTri[2], reads.map(x => ({ name: x.e.name, record: x.e.record })))
    : [];
  const doyInfo = gameTri ? dayOfYearInfo(gameTri[0], gameTri[1], gameTri[2]) : null;
  if (doyInfo) {
    gameLines.push(`Day of year: ${doyInfo.doy}`, `Days remaining: ${doyInfo.remaining}`);
  }
  const riddleHits: string[] = [];
  for (const x of reads) {
    if (x.e.kind !== "team" && x.e.kind !== "player" && x.e.kind !== "city" && x.e.kind !== "stadium") continue;
    const hits = gematriaRiddles(x.e.name, targets);
    for (const h of hits) {
      riddleHits.push(`${x.e.name} = ${h.value} (${h.cipher}) matches ${h.why}`);
    }
  }
  const gematriaLines = riddleHits.length ? ["Phase 2 · Gematria Riddles", ...riddleHits] : ["Phase 2 · Gematria Riddles", "No clean riddle matches on day-of-year or record endpoints."];
  const group = (k: DecodeEntity["kind"]) => reads.filter(x => x.e.kind === k);
  const sections: [string, typeof reads][] = [["PART 2 · THE TEAMS", group("team")], [`PART 3 · ${partThreeTitle || "KEY PLAYER, COACH & OWNER"}`, group("player")], ["PART 4 · THE CITY", group("city")], ["PART 5 · THE STADIUM", group("stadium")]];
  const selected=part==="all" ? sections : sections.filter((_,i)=>["team","player","city","stadium"][i]===part);
  const head = (x: (typeof reads)[number]) => `${(x.e as { edited?: boolean }).edited ? "✎ " : ""}${x.e.side === "away" ? "AWAY · " : x.e.side === "home" ? "HOME · " : ""}${x.e.name}${x.e.role ? ` (${x.e.role})` : ""}`;
  const copy = () => {
    const txt = [title, "", "PART 1 · GAME ENERGIES", ...gameLines.map(l => `• ${l}`),
      ...sections.flatMap(([t, xs]) => ["", t, ...xs.flatMap(x => ["", head(x), ...decodeEntityLines(x.e, x.r).map(l => `• ${l}`)])]),
      "", "SYSTEMIC VERDICT", verdict].join("\n");
    navigator.clipboard?.writeText(txt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  type Tab = "team" | "player" | "place" | "more";
  const alerts = reads.flatMap(x => (x.r?.matrix.today ?? []).map(text => ({ name: x.e.name, text })));
  const energies: [string, string][] = [["Universal Day", show(ge.lp)], ["Secondary", show(ge.secondary)], ["Universal Month", show(ge.universalMonth)], ["Universal Year", show(ge.universalYear)], ["Chinese Year", ge.yearP], ["Chinese Month", ge.monthP]];
  const extraLines = gameLines.slice(6);
  const tabs: [Tab, string, number][] = [["team", "Teams", group("team").length], ["player", "People", group("player").length], ["place", "City & stadium", group("city").length + group("stadium").length], ["more", "More", 0]];
  const cards = (xs: typeof reads) => {
    if (xs.length === 0) return <p className="text-muted-foreground">Not in the feed for this game.</p>;
    const away = xs.filter(x => x.e.side === "away"), home = xs.filter(x => x.e.side === "home"), rest = xs.filter(x => x.e.side === "venue");
    const column = (list: typeof reads) => <div className="min-w-0 space-y-2">{list.map((x, i) => <EntityCard key={`${x.e.name}:${i}`} entity={x.e} read={x.r} edited={!!(x.e as { edited?: boolean }).edited} />)}</div>;
    return <div className="space-y-2">
      {(away.length > 0 || home.length > 0) && <div className={`grid grid-cols-1 gap-2 ${away.length > 0 && home.length > 0 ? "sm:grid-cols-2" : ""}`}>{away.length > 0 && column(away)}{home.length > 0 && column(home)}</div>}
      {rest.length > 0 && <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{rest.map((x, i) => <EntityCard key={`${x.e.name}:${i}`} entity={x.e} read={x.r} edited={!!(x.e as { edited?: boolean }).edited} />)}</div>}
    </div>;
  };
  const energyPanel = <div className="space-y-2">
    {alerts.length > 0 && <div className="space-y-1" role="status" aria-label="Game-day date hits">
      {alerts.map((a, i) => <p key={i} className={`rounded-md border px-2 py-1.5 font-semibold ${/Fatal|Challenging/.test(a.text) ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-primary/40 bg-primary/10 text-primary"}`}>⚡ {a.name}: {a.text}</p>)}
    </div>}
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{energies.map(([label, value]) => <Pill key={label} label={label} value={value} />)}</div>
  </div>;
  const morePanel = <div className="space-y-2">
    {extraLines.length > 0 && <Block title="Calendar context" items={extraLines} />}
    <Block title="Gematria riddles" items={gematriaLines.slice(1)} />
  </div>;
  return (
    <div className="mb-4 rounded-lg border border-border" data-testid="full-decode">
      {(part==="all" || part==="game") && <div className="flex items-center justify-between gap-2 px-3 py-2 bg-muted/40">
        <p className="text-[10px] font-bold tracking-[0.18em] text-primary">FULL DECODE</p>
        <div className="flex gap-1">{editable && <button onClick={() => setEditing(v => !v)} className="text-[10px] font-bold px-2 py-1 rounded border border-primary text-primary">{editing ? "DONE" : "EDIT DATES"}</button>}
        <button onClick={copy} className="text-[10px] font-bold px-2 py-1 rounded bg-primary text-primary-foreground">{copied ? "COPIED" : "COPY DECODE"}</button></div>
      </div>}
      <div className="p-3 space-y-3 text-[11px]">
        {editing && editable && <DateEditor entities={reads.map(x => x.e)} />}
        {(part==="all" || part==="game") && energyPanel}
        {part==="game" && <details><summary className="cursor-pointer text-[10px] font-bold tracking-[0.16em] text-primary">MORE CONTEXT</summary><div className="mt-2">{morePanel}</div></details>}
        {part==="all" && <>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Decode sections">
            {tabs.map(([id, label, count]) => <button key={id} type="button" role="tab" aria-selected={tab===id} onClick={() => setTab(id)} className={`min-h-8 rounded-full border px-3 text-[11px] font-semibold ${tab===id ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>{label}{count ? ` · ${count}` : ""}</button>)}
          </div>
          <div role="tabpanel">
            {tab==="team" && cards(group("team"))}
            {tab==="player" && cards(group("player"))}
            {tab==="place" && cards([...group("city"), ...group("stadium")])}
            {tab==="more" && morePanel}
          </div>
          <div className="rounded-md bg-primary/10 border border-primary/30 p-2">
            <p className="text-[10px] font-bold tracking-[0.16em] text-primary mb-1">SYSTEMIC VERDICT</p>
            <p className="text-foreground">{verdict}</p>
          </div>
        </>}
        {part!=="all" && part!=="game" && selected.map(([t, xs]) => <div key={t}>
          <p className="text-[10px] font-bold tracking-[0.16em] text-primary mb-1">{t}</p>
          {cards(xs)}
        </div>)}
      </div>
    </div>
  );
}

function Pill({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-md border border-border bg-muted/30 px-2 py-1">
    <p className="break-words text-[9px] font-bold uppercase leading-tight tracking-wide text-muted-foreground">{label}</p>
    <p className="break-words text-xs font-bold text-foreground">{value}</p>
  </div>;
}

const DATE_GROUPS = [["Beneficial", "beneficial"], ["Soulmate", "soulmate"], ["Challenging", "challenging"], ["Fatal Attraction", "fatal"]] as const;
function EntityCard({ entity: e, read: r, edited }: { entity: DecodeEntity; read: CycleRead | null; edited: boolean }) {
  const sourceUrl = e.date ? verifiedSourceUrl(e.dateSourceUrl) : undefined;
  const lineupUrl = verifiedSourceUrl(e.lineupSourceUrl);
  const side = e.side === "away" ? "AWAY" : e.side === "home" ? "HOME" : e.kind.toUpperCase();
  const pills: [string, string][] = r ? [["Life Path", show(r.lp)], ["Secondary", show(r.secondary)], ["Year", show(r.py)], ["Month", show(r.pm)], ["Day", show(r.pd)], ["Lucky", String(r.lucky)]] : [];
  if (r?.hourKnown) pills.push(["Hour", `${r.ph[0]} → ${r.ph[1]} → ${r.ph[2]}`]);
  if (e.kind === "player" && e.jersey) pills.push(["Jersey", `#${e.jersey}`]);
  const total = r ? DATE_GROUPS.reduce((n, [, key]) => n + r.matrix[key].length, 0) : 0;
  return <article className="min-w-0 rounded-md border border-border bg-muted/20 p-2" data-testid="decode-card">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[9px] font-bold tracking-[0.16em] text-primary">{side}{e.role ? ` · ${e.role.toUpperCase()}` : ""}{edited ? " · EDITED" : ""}</p>
        <p className="break-words text-sm font-bold text-foreground">{e.name}</p>
        <p className="text-muted-foreground">{r ? `${e.kind === "player" ? "Born" : "Founded"} ${fmtDate(r.date)}` : "Date needed — add a verified birth or founding date"}</p>
      </div>
    </div>
    {r && <>
      {r.matrix.today.map(t => <p key={t} className={`mt-1.5 rounded border px-1.5 py-1 font-semibold ${/Fatal|Challenging/.test(t) ? "border-destructive/40 text-destructive" : "border-primary/40 text-primary"}`}>⚡ {t}</p>)}
      <div className="mt-2 grid grid-cols-3 gap-1">{pills.map(([label, value]) => <Pill key={label} label={label} value={value} />)}</div>
      <p className="mt-2 text-muted-foreground">Chinese year {r.yearP} · month {r.monthP}</p>
      {e.kind === "team" && <p className="text-muted-foreground">Colors: {e.colors?.map(color => `${color} (${learnedColorLabel(color)})`).join(", ") || "not available"} · logo code {teamLogoColorCodeLabel(e.colors ?? [])}</p>}
      <details className="mt-2">
        <summary className="cursor-pointer font-semibold text-primary">Year-round dates · {total}</summary>
        <div className="mt-1.5 space-y-1.5">
          {DATE_GROUPS.map(([label, key]) => <div key={key}>
            <p className="font-bold text-foreground">{label} · {r.matrix[key].length}</p>
            <p className="text-muted-foreground">{r.matrix[key].join(" · ") || "none"}</p>
          </div>)}
        </div>
      </details>
    </>}
    <div className="flex flex-wrap gap-x-3">
      {sourceUrl && <a className="mt-1 inline-block text-[10px] text-primary underline" href={sourceUrl} target="_blank" rel="noreferrer">Verify birth-date source</a>}
      {lineupUrl && <a className="mt-1 inline-block text-[10px] text-primary underline" href={lineupUrl} target="_blank" rel="noreferrer">Verify pregame depth chart{e.lineupSourceUpdated ? ` · updated ${e.lineupSourceUpdated}` : ""}</a>}
    </div>
  </article>;
}

function Block({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-md bg-muted/30 p-2">
      <p className="font-bold text-foreground mb-1">{title}</p>
      <ul className="space-y-0.5">{items.map((l, i) => <li key={i} className={l.startsWith("⚡") ? "text-primary font-semibold" : "text-muted-foreground"}>• {l}</li>)}</ul>
    </div>
  );
}

const iso = (t?: Tri) => (t ? `${t[0]}-${String(t[1]).padStart(2, "0")}-${String(t[2]).padStart(2, "0")}` : "");
function DateEditor({ entities }: { entities: DecodeEntity[] }) {
  const ov = useOverrides();
  return (
    <div className="rounded-md border border-primary/40 p-2 space-y-1">
      <p className="text-[10px] font-bold tracking-[0.16em] text-primary">Dates · saved on this device</p>
      {entities.map(e => {
        const k = entityKey(e.kind, e.name); const o = ov[k];
        return (
          <div key={k} className="flex flex-wrap items-center gap-2">
            <span className="w-48 truncate text-foreground">{e.name} <span className="text-muted-foreground">({e.role ?? e.kind})</span></span>
            <input type="date" defaultValue={o?.date ?? iso(e.date)} onBlur={ev => ev.target.value && setOverride(k, { date: ev.target.value })} className="bg-background border border-border rounded px-1 py-0.5" />
            {e.kind === "player" && <input placeholder="Jersey" defaultValue={o?.jersey ?? e.jersey ?? ""} onBlur={ev => setOverride(k, { jersey: ev.target.value })} className="w-16 bg-background border border-border rounded px-1 py-0.5" />}
            {!e.date && !o && <span className="text-destructive font-semibold">MISSING</span>}
            {o && <><span className="text-primary font-semibold">EDITED</span><button onClick={() => clearOverride(k)} className="underline text-muted-foreground">reset</button></>}
          </div>
        );
      })}
    </div>
  );
}

/** Page-level toolbox: every saved edit, across all sports. */
export function SavedEdits() {
  const ov = useOverrides(); const [open, setOpen] = useState(false); const keys = Object.keys(ov);
  return (
    <div className="mb-4">
      <button onClick={() => setOpen(v => !v)} className="text-xs font-bold px-3 py-1.5 rounded bg-primary text-primary-foreground">DATE TOOLBOX · {keys.length} saved edits</button>
      {open && <div className="mt-2 rounded-lg border border-border p-3 text-[11px] space-y-1">
        <p className="text-muted-foreground">Pick a sport, then press EDIT DATES on any game to change a team, player, coach, city or stadium date. Edits here apply to all future games.</p>
        {keys.length === 0 ? <p className="text-muted-foreground">No edits yet.</p> : keys.map(k => (
          <div key={k} className="flex flex-wrap items-center gap-2">
            <span className="w-56 truncate text-foreground">{k.replace(":", " · ")}</span>
            <input type="date" defaultValue={ov[k].date ?? ""} onBlur={ev => ev.target.value && setOverride(k, { date: ev.target.value })} className="bg-background border border-border rounded px-1 py-0.5" />
            {ov[k].jersey && <span className="text-muted-foreground">#{ov[k].jersey}</span>}
            <button onClick={() => clearOverride(k)} className="underline text-muted-foreground">remove</button>
          </div>))}
      </div>}
    </div>
  );
}

export function gematriaLines(name: string): string[] {
  const c = gematriaOf(name);
  return [
    `English Ordinal: ${c.ordinal}`,
    `Full Reduction: ${c.fullReduction}`,
    `Single Reduction: ${c.singleReduction}`,
    `Reverse Ordinal: ${c.reverseOrdinal}`,
    `Reverse Reduction: ${c.reverseReduction}`,
  ];
}
