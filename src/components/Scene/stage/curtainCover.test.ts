import { describe, it, expect } from "vitest";
import { curtainCover } from "./curtainCover";
import { mulberry32 } from "../portrait/samplePortrait";

const ASPECT = 16 / 9;
const N = 20000;
const lumAt = (c: { colors: Float32Array }, i: number) => 0.299 * c.colors[i * 3] + 0.587 * c.colors[i * 3 + 1] + 0.114 * c.colors[i * 3 + 2];

describe("curtainCover", () => {
  it("returns the requested count, and nothing for 0", () => {
    const c = curtainCover(1234, ASPECT, mulberry32(1));
    expect(c.count).toBe(1234);
    expect(c.positions.length).toBe(1234 * 3);
    expect(c.colors.length).toBe(1234 * 3);
    expect(curtainCover(0, ASPECT, mulberry32(1)).positions.length).toBe(0);
  });

  it("stays inside the stage and lies in the z = 0 plane", () => {
    const c = curtainCover(N, ASPECT, mulberry32(2));
    for (let i = 0; i < N; i++) {
      expect(Math.abs(c.positions[i * 3])).toBeLessThanOrEqual(ASPECT);
      expect(Math.abs(c.positions[i * 3 + 1])).toBeLessThanOrEqual(1);
      expect(c.positions[i * 3 + 2]).toBe(0);
    }
  });

  it("is deterministic for a seeded rng", () => {
    const a = curtainCover(500, ASPECT, mulberry32(9));
    const b = curtainCover(500, ASPECT, mulberry32(9));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
  });

  it("is navy and never too dark to see on near-black", () => {
    const c = curtainCover(N, ASPECT, mulberry32(3));
    let r = 0;
    let b = 0;
    for (let i = 0; i < N; i++) {
      r += c.colors[i * 3];
      b += c.colors[i * 3 + 2];
      expect(lumAt(c, i)).toBeGreaterThanOrEqual(0.18 - 1e-4);
    }
    expect(b / N).toBeGreaterThan(r / N);
  });

  it("shows vertical folds: brightness varies across x", () => {
    const c = curtainCover(N, ASPECT, mulberry32(4));
    const sum = new Float64Array(64);
    const cnt = new Float64Array(64);
    for (let i = 0; i < N; i++) {
      const bin = Math.min(63, Math.floor(((c.positions[i * 3] / ASPECT + 1) / 2) * 64));
      sum[bin] += lumAt(c, i);
      cnt[bin]++;
    }
    const means = Array.from(sum, (s, k) => s / cnt[k]);
    const avg = means.reduce((a, v) => a + v, 0) / 64;
    const std = Math.sqrt(means.reduce((a, v) => a + (v - avg) ** 2, 0) / 64);
    expect(std).toBeGreaterThan(0.03);
  });

  it("covers the whole screen", () => {
    const c = curtainCover(N, ASPECT, mulberry32(5));
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (let i = 0; i < N; i++) {
      xs.add(Math.min(31, Math.floor(((c.positions[i * 3] / ASPECT + 1) / 2) * 32)));
      ys.add(Math.min(31, Math.floor(((c.positions[i * 3 + 1] + 1) / 2) * 32)));
    }
    expect(xs.size).toBe(32);
    expect(ys.size).toBe(32);
  });
});
