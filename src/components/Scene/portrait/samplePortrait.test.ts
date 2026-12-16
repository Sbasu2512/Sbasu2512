import { describe, it, expect } from "vitest";
import { samplePortrait, mulberry32, type RawImage } from "./samplePortrait";

type Px = [number, number, number, number];

function makeImage(width: number, height: number, fill: (x: number, y: number) => Px): RawImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(fill(x, y), (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const WHITE: Px = [255, 255, 255, 255];
const RED: Px = [255, 0, 0, 255];

describe("samplePortrait", () => {
  it("returns no points for an all-white image", () => {
    const cloud = samplePortrait(makeImage(32, 32, () => WHITE), 1000, mulberry32(1));
    expect(cloud.count).toBe(0);
    expect(cloud.positions.length).toBe(0);
  });

  it("returns no points for a fully transparent image", () => {
    const cloud = samplePortrait(makeImage(32, 32, () => [10, 20, 30, 0]), 1000, mulberry32(1));
    expect(cloud.count).toBe(0);
    expect(cloud.positions.length).toBe(0);
  });

  it("returns exactly targetCount points when a foreground exists", () => {
    const img = makeImage(64, 64, (x, y) => (x >= 24 && x < 40 && y >= 24 && y < 40 ? RED : WHITE));
    const cloud = samplePortrait(img, 5000, mulberry32(1));
    expect(cloud.count).toBe(5000);
    expect(cloud.positions.length).toBe(15000);
    expect(cloud.colors.length).toBe(15000);
    expect(cloud.seeds.length).toBe(5000);
    expect(cloud.aspect).toBe(1);
  });

  it("keeps points inside the foreground and takes its colour", () => {
    const img = makeImage(64, 64, (x, y) => (x >= 24 && x < 40 && y >= 24 && y < 40 ? RED : WHITE));
    const cloud = samplePortrait(img, 3000, mulberry32(2));
    for (let i = 0; i < cloud.count; i++) {
      expect(Math.abs(cloud.positions[i * 3])).toBeLessThanOrEqual(0.25 + 1e-6);
      expect(Math.abs(cloud.positions[i * 3 + 1])).toBeLessThanOrEqual(0.25 + 1e-6);
      expect(cloud.colors[i * 3]).toBeGreaterThan(0.9);
      expect(cloud.colors[i * 3 + 1]).toBeLessThan(0.1);
      expect(cloud.colors[i * 3 + 2]).toBeLessThan(0.1);
    }
  });

  it("weights saturated pixels above pale ones", () => {
    const img = makeImage(64, 64, (x) => (x < 32 ? RED : [230, 200, 200, 255]));
    const cloud = samplePortrait(img, 20000, mulberry32(3));
    let left = 0;
    let right = 0;
    for (let i = 0; i < cloud.count; i++) {
      if (cloud.positions[i * 3] < 0) left++;
      else right++;
    }
    expect(left).toBeGreaterThan(2 * right);
  });

  it("is deterministic for a seeded rng", () => {
    const img = makeImage(32, 32, (x) => (x < 16 ? RED : WHITE));
    const a = samplePortrait(img, 500, mulberry32(1));
    const b = samplePortrait(img, 500, mulberry32(1));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
  });

  it("spreads points when targetCount exceeds foreground pixels", () => {
    const img = makeImage(2, 2, () => RED);
    const cloud = samplePortrait(img, 1000, mulberry32(4));
    const distinct = new Set<string>();
    for (let i = 0; i < cloud.count; i++) {
      distinct.add(`${cloud.positions[i * 3]},${cloud.positions[i * 3 + 1]}`);
    }
    expect(distinct.size).toBeGreaterThan(900);
  });

  it("maps image top to +y and keeps aspect", () => {
    const img = makeImage(100, 50, (_x, y) => (y === 0 ? RED : WHITE));
    const cloud = samplePortrait(img, 800, mulberry32(5));
    expect(cloud.aspect).toBe(2);
    for (let i = 0; i < cloud.count; i++) {
      expect(cloud.positions[i * 3 + 1]).toBeGreaterThan(0);
      expect(Math.abs(cloud.positions[i * 3])).toBeLessThanOrEqual(2);
    }
  });
});
