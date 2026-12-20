import { describe, it, expect } from "vitest";
import { pointBudget, dotSizeScale } from "./portraitConfig";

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

describe("dotSizeScale", () => {
  it("is 1 at the reference portrait size (1080p, region height 0.58)", () => {
    expect(dotSizeScale(313.2)).toBeCloseTo(1, 2);
  });

  it("never shrinks dots below 1 on small portraits", () => {
    expect(dotSizeScale(100)).toBe(1);
  });

  it("grows dots in proportion to the portrait on larger screens", () => {
    expect(dotSizeScale(626.4)).toBeCloseTo(2, 2);
  });

  it("caps growth so dots stay fine on very large screens", () => {
    expect(dotSizeScale(5000)).toBe(2.2);
  });
});
