import { useEffect, type MutableRefObject, type RefObject } from "react";
import type { StageProgress } from "@/components/Scene/stage/StageScene";
import { dampProgress, parseStageOverride, scrollProgress, stageWeights } from "@/components/Scene/stage/stageMath";

/**
 * Follows native page scroll (smoothed) and publishes it two ways: `progressRef` for the WebGL stage, and
 * CSS variables `--stage-card` / `--stage-about` (0..1) plus `data-card-on` / `data-about-on` on the container
 * for the DOM overlays. `?stage=<0..1>` freezes progress. With reduced motion there is no scrubbing: the stage
 * snaps between its two settled states at the halfway point.
 */
export function useStageScroll(containerRef: RefObject<HTMLElement>, progressRef: MutableRefObject<StageProgress>): void {
  useEffect(() => {
    window.scrollTo(0, 0);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const override = parseStageOverride(window.location.search);
    const instant = reduce || override !== null;

    const readTarget = () => override ?? scrollProgress(window.scrollY, document.documentElement.scrollHeight, window.innerHeight);
    let target = readTarget();
    let current = target;
    let last = performance.now();
    let raf = 0;

    const publish = () => {
      const el = containerRef.current;
      let weights = stageWeights(current);
      if (reduce) {
        const high = current >= 0.5;
        weights = { card: high ? 0 : 1, toCurtain: high ? 1 : 0, open: high ? 1 : 0, about: high ? 1 : 0 };
      }
      progressRef.current = { toCurtain: weights.toCurtain, open: weights.open };
      if (!el) return;
      el.style.setProperty("--stage-card", String(weights.card));
      el.style.setProperty("--stage-about", String(weights.about));
      el.dataset.cardOn = weights.card > 0.05 ? "true" : "false";
      el.dataset.aboutOn = weights.about > 0.05 ? "true" : "false";
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      current = instant ? target : dampProgress(current, target, dt);
      publish();
    };

    const onScroll = () => {
      target = readTarget();
    };
    if (containerRef.current && reduce) containerRef.current.dataset.reduce = "true";
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    publish();
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [containerRef, progressRef]);
}
