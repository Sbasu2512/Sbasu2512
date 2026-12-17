export const MIN_POINTS = 120_000;
export const MAX_POINTS = 250_000;
const POINTS_PER_DEVICE_PIXEL = 0.06;
const MAX_DPR = 1.5;

/** How many dots to draw: scales with the drawing-buffer area, clamped to a sane range. */
export function pointBudget(width: number, height: number, dpr: number): number {
  const raw = Math.round(width * height * Math.min(dpr, MAX_DPR) * POINTS_PER_DEVICE_PIXEL);
  return Math.min(MAX_POINTS, Math.max(MIN_POINTS, raw));
}

// CSS px per portrait unit at 1920x1080 with the default region (0.58 * 1080 / 2).
const REFERENCE_SCALE = 313.2;
const MAX_DOT_SCALE = 2.2;

/** How much to enlarge each dot so coverage holds up when the portrait grows faster than the point count. */
export function dotSizeScale(uScale: number): number {
  return Math.min(MAX_DOT_SCALE, Math.max(1, uScale / REFERENCE_SCALE));
}
