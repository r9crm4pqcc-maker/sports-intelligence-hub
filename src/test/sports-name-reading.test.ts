import { describe, expect, it } from "vitest";
import { sportsNameReading } from "@/lib/sports-name-reading";
import { runVotes, type VoteInput } from "@/lib/vote-decode";
describe("Sports first-letter and first-vowel method", () => {
  it("Genius starts with G, the seventh letter, so its first-letter energy is 7", () => {
    expect(sportsNameReading("Genius").firstLetter).toEqual({ letter: "G", compound: 7, reduced: 7 });
  });
  it("Home has first vowel O, the fifteenth letter, and 1 + 5 = 6", () => {
    expect(sportsNameReading("Home").firstVowel).toEqual({ letter: "O", compound: 15, reduced: 6 });
  });
  it("never totals the rest of a name or word", () => {
    expect(sportsNameReading("Home")).toEqual(sportsNameReading("Home XYZ ABC"));
  });
  it("keeps both name signals in the last layer as low-weight seasoning without passing", () => {
    const input: VoteInput = { year: 2026, month: 11, day: 7, home: { name: "Genius", people: [] }, away: { name: "Rhythms", people: [] } };
    const result = runVotes(input);
    const first = result.votes.find(v => v.signalId === "Stars & venue/kept-first-letter");
    expect(first?.priority).toBe(8); expect(first?.side).toBe("home");
    expect(result.noPlay).toBe(false);
    expect(result.votes.some(v => v.signalId?.includes("name-number") || v.signalId?.includes("gematria"))).toBe(false);
  });
  it("does not invent a vowel for a name without one", () => expect(sportsNameReading("Rhythms").firstVowel).toBeNull());
});