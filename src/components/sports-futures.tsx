import { useMemo, useState } from "react";
import { scanFutures } from "@/lib/sports-futures";
import type { SportsCatalogRecord } from "@/lib/sports-catalog";

export function SportsFutures({ catalog, league }: { catalog: SportsCatalogRecord[]; league: string }) {
  const [date, setDate] = useState("");
  const reads = useMemo(() => scanFutures(catalog, league, date), [catalog, league, date]);
  return <section aria-label="Championship futures" className="space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-8">
    <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{league} · Futures</p>
    <h1 className="font-display text-3xl font-bold">Championship date scanner</h1>
    <p className="max-w-2xl text-sm text-muted-foreground">Choose the actual championship date. All cataloged teams are compared against that date; title fades stay visible. This is a symbolic compatibility ranking, not verified title odds or a guarantee. Missing birthdays and unconfirmed title lineups are not filled in.</p>
    <label className="flex max-w-sm flex-col gap-2 text-sm font-semibold">Championship date<input type="date" value={date} onChange={e => setDate(e.target.value)} className="rounded-xl border border-border bg-background p-3 text-foreground [color-scheme:dark]" /></label>
    {!date ? <p className="text-sm text-muted-foreground">Enter a championship date to rank contenders.</p> : !reads.length ? <p className="text-sm text-muted-foreground">No teams are cataloged under this league yet.</p> : <>
      <p className="text-sm text-muted-foreground">{reads.length} contenders · Universal Day {reads[0]?.day}. Date compatibility first, then coach alignment; title fades rank below non-fades.</p>
      <div className="grid gap-3 md:grid-cols-2">{reads.map((read, index) => <article key={read.name} className="rounded-2xl border border-border bg-background p-4">
        <div className="flex justify-between gap-3"><h2 className="font-semibold">{index + 1}. {read.name}</h2><span className="shrink-0 text-xs font-bold text-primary">{read.fade ? "TITLE FADE" : read.harmony > 0 ? "FRIENDLY" : read.harmony < 0 ? "ENEMY" : "NEUTRAL"}</span></div>
        <p className="mt-2 text-sm text-muted-foreground">Life Path {read.lp ?? "missing"} · {read.sign ?? "Sign missing"}</p>
        {read.reasons.map(reason => <p key={reason} className="mt-2 text-xs text-primary">{reason}</p>)}
        <p className="mt-2 text-xs text-muted-foreground">{read.missing.length ? `Missing: ${read.missing.join(" · ")}` : "Catalog dates available; confirm championship lineup before betting."}</p>
      </article>)}</div>
    </>}
  </section>;
}
