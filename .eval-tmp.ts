import { loadPatternSeeds, replaySeason } from "./src/lib/sports-pattern-seed";
import { chartOptions } from "./src/lib/sports-compat-chart"; chartOptions.winListTiebreak = true;
import replay from "./src/lib/sports-replay-games.json";
const out = new Map<string, any>();
const seeds = await loadPatternSeeds();
out.set("NFL", seeds.get("NFL"));
const by = new Map<string, any[]>();
for (const g of Object.values(replay as any) as any[]) { const l = by.get(g.league) ?? []; l.push(g); by.set(g.league, l); }
for (const l of ["NBA","NHL","MLB"]) out.set(l, replaySeason(by.get(l) ?? [], l));
let H=0,G=0;
for (const [l, s] of out) {
  const d: Record<string,[number,number]> = {};
  for (const r of s.rows) { if (r.winner==="tie"||!r.decider) continue; const b = d[r.decider] ??= [0,0]; b[1]++; if (r.pick===r.winner) b[0]++; }
  H+=s.hits;G+=s.graded;
  console.log(l, s.hits, s.graded, (100*s.hits/s.graded).toFixed(1), JSON.stringify(d));
}
console.log("ALL",H,G,(100*H/G).toFixed(1));
