/** How long the spinning-logo loader runs, in milliseconds. */
export const LOADER_MS = 2000;

const TURNS = 2;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Rotation of the logo in radians: two full turns over `duration`, easing in and out, clamped at both ends. */
export function spinAngle(elapsed: number, duration: number): number {
  return easeInOutCubic(clamp01(elapsed / duration)) * TURNS * 2 * Math.PI;
}

/** Progress ring fill, 0..1, linear in time. */
export function ringProgress(elapsed: number, duration: number): number {
  return clamp01(elapsed / duration);
}
