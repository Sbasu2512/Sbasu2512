import { liftDark, mulberry32 } from "../portrait/samplePortrait";

export interface CoverCloud {
  count: number;
  /** x, y, z triplets in stage units (viewport height spans y in [-1, 1]); z is 0. */
  positions: Float32Array;
  /** r, g, b triplets in 0..1. */
  colors: Float32Array;
}

/** The cover cloud is generated once at this aspect; the shader stretches it to the viewport (no rebuild on resize). */
export const COVER_ASPECT = 16 / 9;

const NAVY: [number, number, number] = [0.16, 0.24, 0.5];
const LUMA_FLOOR = 0.18; // keeps the darkest folds visible on the near-black background

/** A navy curtain of dots with vertical drapery folds, covering the whole screen. */
export function curtainCover(count: number, vpAspect: number, rng: () => number = mulberry32(1)): CoverCloud {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const nx = rng() * 2 - 1; // -1..1 across the screen
    const ny = rng() * 2 - 1;
    positions[i * 3] = nx * vpAspect;
    positions[i * 3 + 1] = ny;

    // Two folds frequencies plus a slow wobble and a slight vertical drift: crests catch light, troughs go dark.
    const phase = nx * vpAspect;
    const fold = 0.5 * Math.sin(phase * 9 + 0.6 * Math.sin(phase * 2.3) + ny * 0.35) + 0.25 * Math.sin(phase * 23 + 1.7);
    const shade = 0.85 + 0.45 * fold;
    const [r, g, b] = liftDark(NAVY[0] * shade, NAVY[1] * shade, NAVY[2] * shade, LUMA_FLOOR);
    colors[i * 3] = Math.min(1, r);
    colors[i * 3 + 1] = Math.min(1, g);
    colors[i * 3 + 2] = Math.min(1, b);
  }
  return { count, positions, colors };
}
