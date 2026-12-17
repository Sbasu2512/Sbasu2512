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
export function samplePortrait(img: RawImage, targetCount: number, rng: () => number = Math.random): PointCloud {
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
      const background = a < 16 || (min >= 235 && max - min <= 20);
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
    colors[p * 3] = data[lo * 4] / 255;
    colors[p * 3 + 1] = data[lo * 4 + 1] / 255;
    colors[p * 3 + 2] = data[lo * 4 + 2] / 255;
    seeds[p] = rng();
  }
  return { count: targetCount, positions, colors, seeds, aspect };
}
