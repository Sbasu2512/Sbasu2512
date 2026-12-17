import { describe, it, expect } from "vitest";
import { samplePortrait, liftDark, inpaintRect, mulberry32, type RawImage } from "./samplePortrait";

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

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

describe("liftDark", () => {
  it("raises a dark colour to the luminance floor without darkening any channel", () => {
    const [r, g, b] = liftDark(0.05, 0.08, 0.2, 0.22);
    expect(lum(r, g, b)).toBeGreaterThanOrEqual(0.22 - 1e-6);
    expect(r).toBeGreaterThanOrEqual(0.05);
    expect(g).toBeGreaterThanOrEqual(0.08);
    expect(b).toBeGreaterThanOrEqual(0.2);
  });

  it("leaves a bright colour unchanged", () => {
    expect(liftDark(0.9, 0.8, 0.7, 0.22)).toEqual([0.9, 0.8, 0.7]);
  });
});

describe("samplePortrait options", () => {
  const BLUE: Px = [40, 60, 120, 255];

  it("never samples inside an exclude rect", () => {
    const img = makeImage(10, 10, () => BLUE);
    const cloud = samplePortrait(img, 500, mulberry32(3), { exclude: [{ x0: 0.5, y0: 0, x1: 1, y1: 1 }] });
    expect(cloud.count).toBe(500);
    for (let i = 0; i < cloud.count; i++) expect(cloud.positions[i * 3]).toBeLessThan(0);
  });

  it("returns no points when the exclude rect covers the whole image", () => {
    const img = makeImage(10, 10, () => BLUE);
    expect(samplePortrait(img, 100, mulberry32(3), { exclude: [{ x0: 0, y0: 0, x1: 1, y1: 1 }] }).count).toBe(0);
  });

  it("measures exclude rects from the top of the image", () => {
    const img = makeImage(10, 10, () => BLUE);
    const cloud = samplePortrait(img, 400, mulberry32(4), { exclude: [{ x0: 0, y0: 0, x1: 1, y1: 0.5 }] });
    for (let i = 0; i < cloud.count; i++) expect(cloud.positions[i * 3 + 1]).toBeLessThan(0);
  });

  it("lifts dark colours to liftFloor and leaves colours alone without it", () => {
    const img = makeImage(10, 10, () => [10, 20, 60, 255]);
    const lifted = samplePortrait(img, 100, mulberry32(5), { liftFloor: 0.5 });
    for (let i = 0; i < lifted.count; i++) {
      expect(lum(lifted.colors[i * 3], lifted.colors[i * 3 + 1], lifted.colors[i * 3 + 2])).toBeGreaterThanOrEqual(0.5 - 1e-3);
    }
    const plain = samplePortrait(img, 100, mulberry32(5));
    expect(plain.colors[2]).toBeCloseTo(60 / 255, 5);
  });
});

describe("inpaintRect", () => {
  const W = 20;
  const H = 10;
  const img = () => makeImage(W, H, (x) => (x < 10 ? [200, 0, 0, 255] : [0, 0, 200, 255]));
  const px = (im: RawImage, x: number, y: number) => Array.from(im.data.slice((y * W + x) * 4, (y * W + x) * 4 + 4));

  it("copies pixels from the shifted region into the rect and leaves the rest alone", () => {
    const im = inpaintRect(img(), { x0: 0.1, y0: 0.2, x1: 0.3, y1: 0.6 }, 0.5); // source is 10 px to the right
    expect(px(im, 3, 3)).toEqual([0, 0, 200, 255]); // inside the rect: now blue
    expect(px(im, 1, 3)).toEqual([200, 0, 0, 255]); // outside the rect: still red
    expect(px(im, 3, 8)).toEqual([200, 0, 0, 255]); // below the rect: still red
  });

  it("clamps the source at the image edge", () => {
    const im = inpaintRect(img(), { x0: 0.8, y0: 0, x1: 1, y1: 1 }, 0.5);
    expect(px(im, 19, 0)).toEqual([0, 0, 200, 255]);
  });
});
