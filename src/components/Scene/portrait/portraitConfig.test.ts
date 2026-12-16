import { describe, it, expect } from "vitest";
import { pointBudget } from "./portraitConfig";

describe("pointBudget", () => {
  it("scales with viewport area at 1080p", () => {
    expect(pointBudget(1920, 1080, 1)).toBe(124416);
  });

  it("caps DPR at 1.5 and clamps to the maximum", () => {
    expect(pointBudget(3840, 2160, 2)).toBe(250000);
  });

  it("never drops below the minimum", () => {
    expect(pointBudget(300, 300, 1)).toBe(120000);
  });
});
