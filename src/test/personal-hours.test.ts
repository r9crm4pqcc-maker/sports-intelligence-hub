import { describe, expect, it } from "vitest";
import { calendarHourCycles, personalHour, hourReduce, hourLabel } from "@/lib/personal-hours";
describe("user Personal Hour formula", () => {
  it("uses target calendar year before and after birthday", () => {
    expect(calendarHourCycles(12, 10, 2026, 1, 1)).toEqual({ py: 11, pm: 3, pd: 4 });
  });
  it("Pacific roots PD and wraps subtraction from one to nine", () => {
    expect(personalHour(11, "10:00", "09:00", "Pacific")?.value).toBe(1);
    expect(personalHour(1, "10:00", "13:59", "Pacific")?.value).toBe(9);
  });
  it("Central preserves PD 11 before addition", () => { expect(personalHour(11, "10:00", "13:59", "Central")?.value).toBe(22); });
  it("Eastern adds two with hidden 13 preserved", () => { expect(personalHour(11, "10:00", "13:59", "Eastern")?.value).toBe(13); });
  it("at exactly four hours every supported zone uses PD", () => {
    for (const zone of ["Pacific", "Central", "Eastern"]) expect(personalHour(11, "10:00", "14:00", zone)?.value).toBe(11);
  });
  it("preserves masters and hidden numbers but reduces other multi-digit results", () => {
    expect([11, 22, 33, 20, 13, 29, 18].map(hourReduce)).toEqual([11, 22, 33, 20, 13, 11, 9]);
    expect(hourLabel(20)).toBe("20/11 · hidden 11");
  });
  it("never guesses missing times or unsupported zones", () => {
    expect(personalHour(11, "", "14:00", "Central")).toBeNull();
    expect(personalHour(11, "10:00", "25:00", "Central")).toBeNull();
    expect(personalHour(11, "10:00", "14:00", "Mountain")).toBeNull();
  });
});
