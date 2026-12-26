import { describe, expect, it } from "vitest";
import { getTeamMeta } from "@/lib/sports-data";
import { lifePath } from "@/lib/vote-decode";

// The user's rule: founding dates come from the user's own team-dates file (Dec 2026).
// A reading must never be improved by editing stored franchise data.
describe("stored sports data stays as the user has it", () => {
  it("keeps Cincinnati's founding date at September 6, 1968", () => {
    expect(getTeamMeta("Cincinnati Bengals")?.founded).toEqual([1968, 9, 6]);
  });

  it("reads that stored date as Life Path 39/3", () => {
    const [y, m, d] = getTeamMeta("Cincinnati Bengals")!.founded;
    expect(lifePath(y, m, d)).toEqual({ compound: 39, reduced: 3 });
  });

  it("uses the user's dates for the Raiders and Rams", () => {
    expect(getTeamMeta("Las Vegas Raiders")?.founded).toEqual([2020, 1, 22]);
    expect(getTeamMeta("Los Angeles Rams")?.founded).toEqual([2016, 1, 12]);
    expect(getTeamMeta("Los Angeles Clippers")?.founded).toEqual([1984, 5, 16]);
  });

  it("keeps New Orleans' founding date at November 1, 1966", () => {
    expect(getTeamMeta("New Orleans Saints")?.founded).toEqual([1966, 11, 1]);
  });
});
