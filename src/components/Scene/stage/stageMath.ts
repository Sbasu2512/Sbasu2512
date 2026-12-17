/** Scroll windows (fractions of total scroll) for the Landing -> Who Am I stage. */
export const PHASE = { cardEnd: 0.1, dissolveEnd: 0.4, openEnd: 0.8 } as const;

/** Height of the invisible scroll spacer, in viewport heights. */
export const SPACER_VH = 400;

export interface StageWeights {
  card: number;
  toCurtain: number;
  open: number;
  about: number;
}

const clamp01 = (v: number) => (Number.isNaN(v) ? 0 : Math.min(1, Math.max(0, v)));
const ease = (t: number) => t * t * (3 - 2 * t);
const window01 = (p: number, a: number, b: number) => ease(clamp01((p - a) / (b - a)));

export function stageWeights(p: number): StageWeights {
  const q = clamp01(p);
  return {
    card: 1 - window01(q, 0, PHASE.cardEnd),
    toCurtain: window01(q, PHASE.cardEnd, PHASE.dissolveEnd),
    open: window01(q, PHASE.dissolveEnd, PHASE.openEnd),
    about: window01(q, PHASE.openEnd, 1),
  };
}

/** Native scroll position as 0..1 across the scrollable range. */
export function scrollProgress(scrollY: number, scrollHeight: number, viewportHeight: number): number {
  const range = scrollHeight - viewportHeight;
  if (!(range > 0)) return 0;
  return clamp01(scrollY / range);
}

/** Exponential follow of `target`; `response` is the time constant in seconds. */
export function dampProgress(current: number, target: number, dt: number, response = 0.12): number {
  const from = clamp01(current);
  const to = clamp01(target);
  if (!(dt > 0)) return from;
  const alpha = 1 - Math.exp(-dt / response);
  return clamp01(from + (to - from) * alpha);
}

/** `?stage=<0..1>` freezes the stage at that progress; null when absent or not a number. */
export function parseStageOverride(search: string): number | null {
  const raw = new URLSearchParams(search).get("stage");
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? clamp01(n) : null;
}

/**
 * Places the illustration fully visible ("contain"), anchored to the right edge, vertically centred.
 * `scale` is CSS px per image unit (image height spans [-1, 1]); `centerX/centerY` are the image
 * centre's offset from the viewport centre in px, y up.
 */
export function illustrationLayout(vpW: number, vpH: number, imgAspect: number): { scale: number; centerX: number; centerY: number } {
  const scale = Math.min(vpH / 2, vpW / (2 * imgAspect));
  return { scale, centerX: vpW / 2 - imgAspect * scale, centerY: 0 };
}
