export const MIN_POINTS = 120_000;
export const MAX_POINTS = 250_000;
const POINTS_PER_DEVICE_PIXEL = 0.06;
const MAX_DPR = 1.5;

/** How many dots to draw: scales with the drawing-buffer area, clamped to a sane range. */
export function pointBudget(width: number, height: number, dpr: number): number {
  const raw = Math.round(width * height * Math.min(dpr, MAX_DPR) * POINTS_PER_DEVICE_PIXEL);
  return Math.min(MAX_POINTS, Math.max(MIN_POINTS, raw));
}
