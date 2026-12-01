import { describe, expect, it } from "vitest";
import { getTeamMeta } from "@/lib/sports-data";
import { lifePath } from "@/lib/vote-decode";

// The user's rule: the dates already in the app are theirs — keep them.
// A reading must never be improved by editing stored franchise data.
describe("stored sports data stays as the user has it", () => {
  it("keeps Cincinnati's founding date at May 24, 1967", () => {
    expect(getTeamMeta("Cincinnati Bengals")?.founded).toEqual([1967, 5, 24]);
  });

  it("reads that stored date as Life Path 34/7, not 33", () => {
    const [y, m, d] = getTeamMeta("Cincinnati Bengals")!.founded;
    expect(lifePath(y, m, d)).toEqual({ compound: 34, reduced: 7 });
  });

  it("keeps New Orleans' founding date at November 1, 1966", () => {
    expect(getTeamMeta("New Orleans Saints")?.founded).toEqual([1966, 11, 1]);
  });
});
