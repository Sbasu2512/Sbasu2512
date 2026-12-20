import { describe, it, expect } from "vitest";
import { stageWeights, scrollProgress, dampProgress, parseStageOverride, illustrationLayout, PHASE, SPACER_VH } from "./stageMath";

describe("stageWeights", () => {
  it("starts on the landing", () => {
    expect(stageWeights(0)).toEqual({ card: 1, toCurtain: 0, open: 0, about: 0 });
  });
  it("is fully dissolved at the end of the dissolve window", () => {
    const w = stageWeights(PHASE.dissolveEnd);
    expect(w.toCurtain).toBe(1);
    expect(w.open).toBe(0);
  });
  it("is fully open at the end of the open window", () => {
    const w = stageWeights(PHASE.openEnd);
    expect(w.open).toBe(1);
    expect(w.about).toBe(0);
  });
  it("ends on the illustration with the About panel", () => {
    expect(stageWeights(1)).toEqual({ card: 0, toCurtain: 1, open: 1, about: 1 });
  });
  it("never decreases toCurtain/open/about as p grows, never increases card", () => {
    let prev = stageWeights(0);
    for (let i = 1; i <= 100; i++) {
      const w = stageWeights(i / 100);
      expect(w.toCurtain).toBeGreaterThanOrEqual(prev.toCurtain);
      expect(w.open).toBeGreaterThanOrEqual(prev.open);
      expect(w.about).toBeGreaterThanOrEqual(prev.about);
      expect(w.card).toBeLessThanOrEqual(prev.card);
      prev = w;
    }
  });
  it("treats NaN as 0 and clamps out-of-range input", () => {
    expect(stageWeights(NaN)).toEqual(stageWeights(0));
    expect(stageWeights(-3)).toEqual(stageWeights(0));
    expect(stageWeights(7)).toEqual(stageWeights(1));
  });
  it("uses a 400vh spacer", () => {
    expect(SPACER_VH).toBe(400);
  });
});

describe("scrollProgress", () => {
  it("maps scrollY across the scrollable range and clamps", () => {
    expect(scrollProgress(0, 4000, 1000)).toBe(0);
    expect(scrollProgress(3000, 4000, 1000)).toBe(1);
    expect(scrollProgress(1500, 4000, 1000)).toBe(0.5);
    expect(scrollProgress(5000, 4000, 1000)).toBe(1);
    expect(scrollProgress(-50, 4000, 1000)).toBe(0);
  });
  it("is 0 when nothing can scroll", () => {
    expect(scrollProgress(0, 1000, 1000)).toBe(0);
    expect(scrollProgress(10, 900, 1000)).toBe(0);
  });
});

describe("dampProgress", () => {
  it("does not move when dt is 0 and snaps on a huge dt", () => {
    expect(dampProgress(0.2, 0.8, 0)).toBe(0.2);
    expect(dampProgress(0.2, 0.8, 1e6)).toBe(0.8);
  });
  it("moves toward the target without overshooting", () => {
    const next = dampProgress(0, 1, 1 / 60);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
    let v = 0;
    for (let i = 0; i < 120; i++) {
      v = dampProgress(v, 1, 1 / 60);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(1 - v).toBeLessThan(0.01);
  });
  it("stays within [0, 1] and survives NaN", () => {
    expect(dampProgress(0.5, 9, 1e6)).toBe(1);
    expect(dampProgress(0.5, -9, 1e6)).toBe(0);
    expect(Number.isFinite(dampProgress(NaN, 0.5, 0.016))).toBe(true);
    expect(Number.isFinite(dampProgress(0.5, NaN, 0.016))).toBe(true);
  });
});

describe("parseStageOverride", () => {
  it("reads and clamps ?stage", () => {
    expect(parseStageOverride("?stage=0.5")).toBe(0.5);
    expect(parseStageOverride("?render=webgl&stage=2")).toBe(1);
    expect(parseStageOverride("?stage=-1")).toBe(0);
  });
  it("returns null when absent or not a number", () => {
    expect(parseStageOverride("")).toBeNull();
    expect(parseStageOverride("?stage=abc")).toBeNull();
    expect(parseStageOverride("?stage=")).toBeNull();
  });
});

describe("illustrationLayout", () => {
  const aspect = 16 / 9;
  it("fills a 16:9 viewport exactly", () => {
    const l = illustrationLayout(1920, 1080, aspect);
    expect(l.scale * 2).toBeCloseTo(1080, 6);
    expect(l.centerX).toBeCloseTo(0, 6);
    expect(l.centerY).toBeCloseTo(0, 6);
  });
  it("fits by width and centres vertically on a taller viewport", () => {
    const l = illustrationLayout(1920, 1200, aspect);
    expect(l.scale * 2 * aspect).toBeCloseTo(1920, 6);
    expect(l.centerY).toBeCloseTo(0, 6);
  });
  it("anchors right and keeps the left edge on screen on an ultrawide viewport", () => {
    const l = illustrationLayout(2560, 1080, aspect);
    const right = l.centerX + l.scale * aspect;
    const left = l.centerX - l.scale * aspect;
    expect(right).toBeCloseTo(1280, 6);
    expect(left).toBeGreaterThan(-1280);
  });
});
