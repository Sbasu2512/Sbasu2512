import { useEffect, useRef, useState } from "react";
import { useAudio } from "@/context/AudioContext";
import { LOADER_MS, ringProgress, spinAngle } from "./loaderMath";
import styles from "./Loader.module.scss";

const LOGO_SRC = "/logo-sb.svg";
const FALLBACK_LOGO_SRC = "/logo.png";
const PORTRAIT_SRC = "/hero/portrait.jpg";
const REDUCED_MOTION_MS = 600;
const LEAVE_MS = 650;
const RING_RADIUS = 74;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** The SB logo spins (eased) inside a thin progress ring, then fades into the landing page. */
export default function Loader({ onDone }: { onDone: () => void }) {
  const { setScene } = useAudio();
  const logoRef = useRef<HTMLImageElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const [logoSrc, setLogoSrc] = useState(LOGO_SRC);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => setScene("space"), [setScene]);

  // Start fetching the hero portrait while the logo spins, so the dots can build the moment we leave.
  useEffect(() => {
    new Image().src = PORTRAIT_SRC;
  }, []);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduce ? REDUCED_MOTION_MS : LOADER_MS;
    const start = performance.now();
    let raf = 0;
    let doneTimer = 0;
    let finished = false;

    const tick = (now: number) => {
      const elapsed = now - start;
      if (logoRef.current && !reduce) logoRef.current.style.transform = `rotate(${spinAngle(elapsed, duration)}rad)`;
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(RING_LENGTH * (1 - ringProgress(elapsed, duration)));
      if (elapsed < duration) {
        raf = requestAnimationFrame(tick);
      } else if (!finished) {
        finished = true;
        setLeaving(true);
        doneTimer = window.setTimeout(() => onDoneRef.current(), LEAVE_MS);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div className={[styles.loader, leaving ? styles.leaving : ""].join(" ")} role="status" aria-label="Loading">
      <div className={styles.stage}>
        <svg className={styles.ring} viewBox="0 0 160 160" aria-hidden="true">
          <circle className={styles.ringTrack} cx="80" cy="80" r={RING_RADIUS} />
          <circle
            ref={ringRef}
            className={styles.ringFill}
            cx="80"
            cy="80"
            r={RING_RADIUS}
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH}
          />
        </svg>
        <img
          ref={logoRef}
          className={styles.logo}
          src={logoSrc}
          alt=""
          width={112}
          height={112}
          decoding="async"
          onError={() => setLogoSrc((s) => (s === LOGO_SRC ? FALLBACK_LOGO_SRC : s))}
        />
      </div>
    </div>
  );
}
