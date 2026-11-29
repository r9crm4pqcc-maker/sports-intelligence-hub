import { describe, expect, it } from "vitest";
import { FAMILY_WEIGHTS, familyOf, familyCorePick, scoreFamilies } from "./sports-family-weights";

const v = (side: "home" | "away", layer: any, weight = 1, signalId = "", reason = "x") =>
  ({ side, layer, weight, signalId, reason }) as any;

describe("family-weighted core", () => {
  it("weights sum to 100%", () => {
    const total = Object.values(FAMILY_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 10);
  });
  it("maps layers to families and sends Personal Day to records", () => {
    expect(familyOf(v("home", "Number pairs"))).toBe("lifePathPair");
    expect(familyOf(v("home", "Chinese zodiac"))).toBe("enemyYearChinese");
    expect(familyOf(v("home", "Game-day energy", 1, "Game-day energy/personal-day-friend"))).toBe("recordsPersonalDay");
    expect(familyOf(v("home", "Colors"))).toBeNull();
  });
  it("counts a family once: many small votes on one side give the same family score as one", () => {
    const one = scoreFamilies([v("home", "Stars & venue", 1)]).homeVenue;
    const many = scoreFamilies([v("home", "Stars & venue", 0.1), v("home", "Stars & venue", 0.1), v("home", "Stars & venue", 0.1)]).homeVenue;
    expect(one).toBe(1);
    expect(many).toBe(1);
  });
  it("picks the side with the larger weighted total, and null on an empty tie", () => {
    expect(familyCorePick([v("home", "Number pairs")])).toBe("home");
    expect(familyCorePick([v("away", "Chinese zodiac")])).toBe("away");
    expect(familyCorePick([])).toBeNull();
  });
});
