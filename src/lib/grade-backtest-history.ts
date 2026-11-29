// Regenerates the winner-based grade summary from sports-backtest-history.json.
// Run with: node --experimental-strip-types src/lib/grade-backtest-history.ts
import { readFileSync, writeFileSync } from "node:fs";
import { gradeWinner, type GradedRow } from "./sports-grader.ts";

const history = JSON.parse(readFileSync(new URL("./sports-backtest-history.json", import.meta.url), "utf8"));
const rows: GradedRow[] = history.days.flatMap((d: any) =>
  d.rows.map((r: any) => ({ id: r.id, league: r.league, date: r.date, pick: r.baselinePick, actual: r.actual })),
);

const summary = gradeWinner(rows);
writeFileSync(
  new URL("./sports-grade-summary.json", import.meta.url),
  JSON.stringify({ basis: "winner", source: "sports-backtest-history.json (retrospective replay, baselinePick vs actual winner)", ...summary }, null, 2) + "\n",
);
console.log(`overall ${summary.hits}/${summary.total} (${(summary.rate * 100).toFixed(1)}%), skipped ${summary.skipped}`);
for (const l of summary.byLeague) {
  console.log(`${l.league.padEnd(20)} ${String(l.hits).padStart(3)}/${String(l.total).padEnd(3)} ${(l.rate * 100).toFixed(1).padStart(5)}%  95% ${(l.low95 * 100).toFixed(0)}-${(l.high95 * 100).toFixed(0)}%`);
}
