import { gameEnergies, show } from "@/lib/full-decode";
import { numberFamily } from "@/lib/strict-props";
import { dayRoot } from "@/lib/sports-final-rules";
import { displayDate } from "@/lib/display-date";

const STEPS = [
  ["Read the day", "Start with the Universal Day, the calendar day and their number family below."],
  ["Check date hits", "Open a game's Full Decode. Any Beneficial, Soulmate or Fatal Attraction date for a team or starter is pinned at the top."],
  ["Head-to-head, then the day", "The pick on each game card already reads the team chart first and the day second, in the fixed order."],
  ["Tiebreakers and props", "Jersey-on-the-date, lucky numbers, city and stadium come last. Then open Player props for the strict board."],
] as const;

/** The same four steps for any slate date; it only reads the calendar, never a result. */
export function DailyRoutine({ date }: { date: string }) {
  const parts = date.split("-").map(Number);
  const [y, m, d] = parts;
  if (!y || !m || !d) return null;
  const day = gameEnergies([y, m, d], null);
  const pills: [string, string][] = [
    ["Universal Day", show(day.lp)],
    ["Calendar day", d === dayRoot(d) ? `${d}` : `${d}/${dayRoot(d)}`],
    ["Day family", numberFamily(day.lp.reduced)],
    ["Date family", numberFamily(d)],
  ];
  return (
    <details className="rounded-xl border border-border bg-card p-4" data-testid="daily-routine">
      <summary className="cursor-pointer text-sm font-semibold">Daily routine · {displayDate(date)}</summary>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {pills.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="font-display text-lg font-bold text-primary">{value}</p>
          </div>
        ))}
      </div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-3 rounded-lg border border-border p-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary font-display text-sm font-bold text-primary-foreground">{i + 1}</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">Every number belongs to one of three families (3-6-9, 1-5-7, 2-4-8-11-22), so the routine works on any date. It organizes the read; it does not make a result certain.</p>
    </details>
  );
}
