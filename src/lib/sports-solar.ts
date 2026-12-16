import { Body, HourAngle, Observer } from "astronomy-engine";
export type SolarTimingInput = { startTime?: string; longitude?: number; regulationMinutes?: number };
/** Apparent solar clock from the Sun's hour angle. No phone timezone or DST enters it. */
export function solarClock(instant: string, longitude: number): number | null {
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime()) || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return (HourAngle(Body.Sun, date, new Observer(0, longitude, 0)) + 12) % 24;
}
export function solarClosing(input: SolarTimingInput | undefined): { kickoff: number; close: number; hour: number; label: string } | null {
  if (!input?.startTime || input.longitude == null || input.regulationMinutes == null || !Number.isInteger(input.regulationMinutes) || input.regulationMinutes <= 0 || input.regulationMinutes > 600) return null;
  const kickoff = solarClock(input.startTime, input.longitude);
  if (kickoff == null) return null;
  const close = solarClock(new Date(Date.parse(input.startTime) + input.regulationMinutes * 60000).toISOString(), input.longitude);
  if (close == null) return null;
  const minutes = Math.floor(close * 60);
  return { kickoff, close, hour: Math.floor(close) % 12 || 12, label: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")} solar` };
}
