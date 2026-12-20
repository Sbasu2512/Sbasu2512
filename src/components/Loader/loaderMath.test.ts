import { describe, it, expect } from "vitest";
import { spinAngle, ringProgress, LOADER_MS } from "./loaderMath";

describe("loaderMath", () => {
  it("runs the loader for about two seconds", () => {
    expect(LOADER_MS).toBe(2000);
  });

  it("starts the spin at rest", () => {
    expect(spinAngle(0, 2000)).toBe(0);
  });

  it("finishes the spin after two full turns", () => {
    expect(spinAngle(2000, 2000)).toBeCloseTo(4 * Math.PI, 10);
  });

  it("holds the final angle after the duration", () => {
    expect(spinAngle(5000, 2000)).toBeCloseTo(4 * Math.PI, 10);
  });

  it("is halfway round at the midpoint (ease-in-out is symmetric)", () => {
    expect(spinAngle(1000, 2000)).toBeCloseTo(2 * Math.PI, 10);
  });

  it("eases in: the first tenth of the time covers far less than a tenth of the angle", () => {
    expect(spinAngle(200, 2000)).toBeLessThan(0.1 * 0.1 * 4 * Math.PI);
  });

  it("clamps ring progress below zero", () => {
    expect(ringProgress(-5, 2000)).toBe(0);
  });

  it("advances ring progress linearly", () => {
    expect(ringProgress(1000, 2000)).toBe(0.5);
  });

  it("clamps ring progress above one", () => {
    expect(ringProgress(9999, 2000)).toBe(1);
  });
});
