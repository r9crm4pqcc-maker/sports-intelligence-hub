/** User-defined Personal Hours. Independent of the fixed game-pick hierarchy. */
export type HourZone = "Pacific" | "Central" | "Eastern";
const sum = (n: number) => [...String(n)].reduce((a, d) => a + Number(d), 0);
export function hourReduce(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new Error("A nonnegative whole number is required");
  while (n > 9 && ![11, 22, 33, 20, 13].includes(n)) n = sum(n);
  return n;
}
export function hourLabel(n: number): string {
  return n === 20 ? "20/11 · hidden 11" : n === 13 ? "13 · hidden 33" : String(n);
}
const cycleValue = (n: number) => n === 20 ? 11 : n;
export function calendarHourCycles(bm: number, bd: number, year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (!Number.isInteger(bm) || bm < 1 || bm > 12 || !Number.isInteger(bd) || bd < 1 || bd > new Date(Date.UTC(2000, bm, 0)).getUTCDate() || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error("A valid birth month/day and target date are required");
  const py = hourReduce(bm + bd + year);
  const pm = hourReduce(cycleValue(py) + cycleValue(hourReduce(month)));
  const pd = hourReduce(cycleValue(pm) + cycleValue(hourReduce(day)));
  return { py, pm, pd };
}
export function clockMinutes(value: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}
export function personalHour(pd: number, birthTime: string, targetTime: string, zone: string) {
  const birth = clockMinutes(birthTime), target = clockMinutes(targetTime);
  if (birth == null || target == null || !["Pacific", "Central", "Eastern"].includes(zone) || !Number.isInteger(pd) || pd < 1) return null;
  const beforeRollover = target - birth < 240;
  const day = cycleValue(pd);
  let raw = day;
  if (beforeRollover) {
    if (zone === "Pacific") { let root = day; while (root > 9) root = sum(root); raw = root - 1 || 9; }
    else raw = day + (zone === "Central" ? 11 : 2);
  }
  const value = hourReduce(raw);
  return { value, label: hourLabel(value), beforeRollover, raw };
}
