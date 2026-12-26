import { useState } from "react";
import { calendarHourCycles, personalHour, hourLabel } from "@/lib/personal-hours";
export function PersonalHourCalculator({ birth, game }: { birth: readonly number[]; game: readonly number[] }) {
  const [time, setTime] = useState("");
  const [birthTime, setBirthTime] = useState("");
  const [zone, setZone] = useState("");
  const cycles = calendarHourCycles(birth[1], birth[2], game[0], game[1], game[2]);
  const result = personalHour(cycles.pd, birthTime, time, zone);
  return <details className="mt-3 rounded-lg border border-border p-3">
    <summary className="cursor-pointer text-sm font-semibold text-primary">Personal Hour · your formula</summary>
    <p className="mt-2 text-xs text-muted-foreground">Calendar-year cycles: PY {hourLabel(cycles.py)} · PM {hourLabel(cycles.pm)} · PD {hourLabel(cycles.pd)}. Separate from the sports pick.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-3">
      <label className="text-xs text-muted-foreground">Birth time<input aria-label="Birth time" type="time" value={birthTime} onChange={e => setBirthTime(e.target.value)} className="mt-1 block w-full rounded border border-border bg-background p-2 text-foreground" /></label>
      <label className="text-xs text-muted-foreground">Target time<input aria-label="Target time" type="time" value={time} onChange={e => setTime(e.target.value)} className="mt-1 block w-full rounded border border-border bg-background p-2 text-foreground" /></label>
      <label className="text-xs text-muted-foreground">Target clock zone<select aria-label="Target clock zone" value={zone} onChange={e => setZone(e.target.value)} className="mt-1 block w-full rounded border border-border bg-background p-2 text-foreground"><option value="">Choose zone</option>{["Pacific", "Central", "Eastern"].map(z => <option key={z}>{z}</option>)}</select></label>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Enter both wall-clock times in the selected zone. No birth time is assumed. Inputs are temporary.</p>
    <p role="status" className="mt-2 text-sm font-bold text-foreground">{result ? `Personal Hour ${result.label} · ${result.beforeRollover ? "before" : "after"} the 4-hour rollover` : "Unavailable — birth time, target time and a supported zone are required."}</p>
  </details>;
}
