export interface RawImage {
  /** RGBA, row-major, 4 bytes per pixel. */
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface PointCloud {
  count: number;
  /** x, y, z triplets. Image height spans y in [-1, 1] (up is +y); x spans [-aspect, aspect]; z is 0. */
  positions: Float32Array;
  /** r, g, b triplets in 0..1, taken from the sampled pixel. */
  colors: Float32Array;
  /** One per point, in [0, 1). Drives per-point delay and size in the shader. */
  seeds: Float32Array;
  /** width / height of the source image. */
  aspect: number;
}

/** A rectangle in image fractions (0..1); y is measured from the top of the image. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SampleOptions {
  /** Regions treated as background (never sampled), e.g. a stray watermark. */
  exclude?: Rect[];
  /** Minimum relative luminance (0..1) for sampled colours; darker ones are mixed toward white. */
  liftFloor?: number;
}

/**
 * Paints over `rect` (image fractions, y from the top) with the pixels found `dxFraction` of the image
 * width to its right (negative = left), clamped to the image. Used to remove a stray mark by copying
 * nearby texture over it. Mutates and returns `img`.
 */
export function inpaintRect(img: RawImage, rect: Rect, dxFraction: number): RawImage {
  const { data, width: w, height: h } = img;
  const x0 = Math.max(0, Math.floor(rect.x0 * w));
  const x1 = Math.min(w, Math.ceil(rect.x1 * w));
  const y0 = Math.max(0, Math.floor(rect.y0 * h));
  const y1 = Math.min(h, Math.ceil(rect.y1 * h));
  const dx = Math.round(dxFraction * w);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const sx = Math.min(w - 1, Math.max(0, x + dx));
      data.copyWithin((y * w + x) * 4, (y * w + sx) * 4, (y * w + sx) * 4 + 4);
    }
  }
  return img;
}

/** Lifts a colour's luminance to at least `floor` by mixing toward white; bright colours pass through unchanged. */
export function liftDark(r: number, g: number, b: number, floor: number): [number, number, number] {
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  if (l >= floor || l >= 1) return [r, g, b];
  const t = (floor - l) / (1 - l);
  return [r + (1 - r) * t, g + (1 - g) * t, b + (1 - b) * t];
}

/** Small seedable PRNG so sampling can be made deterministic in tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EMPTY: Omit<PointCloud, "aspect"> = {
  count: 0,
  positions: new Float32Array(0),
  colors: new Float32Array(0),
  seeds: new Float32Array(0),
};

/**
 * Turns a portrait into a weighted point cloud. Near-white / transparent pixels are background
 * (weight 0). Everything else is weighted toward saturated colour and luminance edges, so the
 * outline, glasses, hair and shirt read clearly. Points are drawn with replacement and jittered
 * inside their pixel, so asking for more points than pixels never stacks duplicates.
 */
export function samplePortrait(img: RawImage, targetCount: number, rng: () => number = Math.random, opts: SampleOptions = {}): PointCloud {
  const exclude = opts.exclude ?? [];
  const { data, width: w, height: h } = img;
  const aspect = w / h;
  if (targetCount <= 0 || w === 0 || h === 0) return { ...EMPTY, aspect };

  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    lum[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
  }
  const at = (x: number, y: number) => lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];

  // Cumulative weights; background pixels add nothing.
  const cumulative = new Float64Array(n);
  let total = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const a = data[i * 4 + 3];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const fx = (x + 0.5) / w;
      const fy = (y + 0.5) / h;
      const excluded = exclude.some((r) => fx >= r.x0 && fx < r.x1 && fy >= r.y0 && fy < r.y1);
      const background = excluded || a < 16 || (min >= 235 && max - min <= 20);
      if (!background) {
        const saturation = max === 0 ? 0 : (max - min) / max;
        const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
        const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
        // 4 is the largest single-axis Sobel response for luminance in 0..1.
        const edge = Math.min(1, Math.hypot(gx, gy) / 4);
        total += 0.8 + 2.0 * saturation + 3.0 * edge;
      }
      cumulative[i] = total;
    }
  }
  if (total === 0) return { ...EMPTY, aspect };

  const positions = new Float32Array(targetCount * 3);
  const colors = new Float32Array(targetCount * 3);
  const seeds = new Float32Array(targetCount);

  for (let p = 0; p < targetCount; p++) {
    const target = rng() * total;
    // First pixel whose cumulative weight exceeds the target.
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] > target) hi = mid;
      else lo = mid + 1;
    }
    const px = lo % w;
    const py = (lo - px) / w;
    positions[p * 3] = ((px + rng()) / w * 2 - 1) * aspect;
    positions[p * 3 + 1] = 1 - ((py + rng()) / h) * 2;
    positions[p * 3 + 2] = 0;
    let cr = data[lo * 4] / 255;
    let cg = data[lo * 4 + 1] / 255;
    let cb = data[lo * 4 + 2] / 255;
    if (opts.liftFloor !== undefined) [cr, cg, cb] = liftDark(cr, cg, cb, opts.liftFloor);
    colors[p * 3] = cr;
    colors[p * 3 + 1] = cg;
    colors[p * 3 + 2] = cb;
    seeds[p] = rng();
  }
  return { count: targetCount, positions, colors, seeds, aspect };
}
