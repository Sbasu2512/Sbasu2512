import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { useRenderMode } from "@/hooks/useRenderMode";
import { inpaintRect, samplePortrait, type RawImage } from "../portrait/samplePortrait";
import { pointBudget, dotSizeScale } from "../portrait/portraitConfig";
import { curtainCover } from "./curtainCover";
import { STAGE_VERT, STAGE_FRAG } from "./stageShaders";
import { illustrationLayout, parseStageOverride, stageWeights } from "./stageMath";
import styles from "../Scene.module.scss";

export interface StageProgress {
  /** 0..1: portrait -> curtain. */
  toCurtain: number;
  /** 0..1: curtain drawn aside -> illustration. */
  open: number;
}

export interface StageSceneProps {
  portraitSrc: string;
  illustrationSrc: string;
  /** Written by `useStageScroll`, read every frame. */
  progressRef: MutableRefObject<StageProgress>;
  /** Where the portrait sits, as fractions of the viewport. */
  portraitRegion?: { top: number; height: number };
}

const DEFAULT_REGION = { top: 0.1, height: 0.58 };
const MAX_SAMPLE_EDGE = 1024;
const LOAD_TIMEOUT_MS = 8000;
const SETTLED_TIME = 10; // seconds: far past the eruption
// Gemini sparkle mark on the illustration (image fractions, y from the top). It must never become dots, and
// excluding it would leave a hole in the curtain, so it is painted over with curtain texture from its right.
const SPARKLE_RECT = { x0: 0.889, y0: 0.805, x1: 0.932, y1: 0.878 };
const SPARKLE_SOURCE_DX = 0.04;
const ILLUSTRATION_LIFT = 0.22;

function loadRaw(src: string): Promise<{ raw: RawImage; aspect: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error(`could not load ${src}`));
    image.onload = () => {
      try {
        const longEdge = Math.max(image.naturalWidth, image.naturalHeight);
        const k = Math.min(1, MAX_SAMPLE_EDGE / longEdge);
        const cw = Math.max(1, Math.round(image.naturalWidth * k));
        const ch = Math.max(1, Math.round(image.naturalHeight * k));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("2d canvas unavailable");
        ctx.drawImage(image, 0, 0, cw, ch);
        resolve({ raw: ctx.getImageData(0, 0, cw, ch), aspect: cw / ch });
      } catch (err) {
        reject(err);
      }
    };
    image.src = src;
  });
}

/**
 * The scroll stage's one canvas. A single Points draw: each dot holds a portrait position, a curtain position
 * and an illustration position, and the vertex shader mixes them from the scroll progress. Same guard pattern
 * as PhotoScene: any WebGL or image failure drops the site to the gradient themes instead of a blank page.
 */
export default function StageScene({ portraitSrc, illustrationSrc, progressRef, portraitRegion = DEFAULT_REGION }: StageSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const regionRef = useRef(portraitRegion);
  regionRef.current = portraitRegion;
  const [ready, setReady] = useState(false);
  const { fallBackToGradient } = useRenderMode();

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
    } catch (err) {
      fallBackToGradient(`StageScene: WebGL unavailable (${String(err)})`);
      return;
    }

    let disposed = false;
    let raf = 0;
    let lostTimer = 0;
    let loadTimer = 0;
    let dipTimer = 0;
    let ro: ResizeObserver | undefined;
    let geometry: THREE.BufferGeometry | undefined;
    let material: THREE.ShaderMaterial | undefined;
    const cleanups: Array<() => void> = [];

    try {
      renderer.setClearColor(0x05070c, 1);
      mount.appendChild(renderer.domElement);
      renderer.domElement.className = styles.photoCanvas;

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const override = parseStageOverride(window.location.search);

      const uniforms = {
        uTime: { value: reduce ? SETTLED_TIME : 0 },
        uToCurtain: { value: 0 },
        uOpen: { value: 0 },
        uDpr: { value: dpr },
        uSize0: { value: 1 },
        uSize2: { value: 1 },
        uMouse: { value: new THREE.Vector2(9999, 9999) }, // far away until the pointer moves
        uScale0: { value: 1 },
        uCenter0: { value: new THREE.Vector2(0, 0) },
        uScaleStage: { value: 1 },
        uScale2: { value: 1 },
        uCenter2: { value: new THREE.Vector2(0, 0) },
        uHalfW: { value: 1 },
      };

      let built = false;
      let illusAspect = 16 / 9;
      let coverAspect = 0;
      let pointCount = 0;
      let lastKey = "";

      const draw = () => {
        try {
          renderer.render(scene, camera);
        } catch (err) {
          cancelAnimationFrame(raf);
          fallBackToGradient(`StageScene: render failed (${String(err)})`);
        }
      };

      const currentProgress = (): StageProgress => {
        if (override !== null) {
          const w = stageWeights(override);
          return { toCurtain: w.toCurtain, open: w.open };
        }
        return progressRef.current;
      };

      function rebuildCover(vpAspect: number) {
        if (!geometry || pointCount === 0) return;
        const cover = curtainCover(pointCount, vpAspect);
        geometry.setAttribute("aCover", new THREE.BufferAttribute(cover.positions, 3));
        geometry.setAttribute("aColorCover", new THREE.BufferAttribute(cover.colors, 3));
        coverAspect = vpAspect;
      }

      function layout() {
        const w = Math.max(1, mount!.clientWidth);
        const h = Math.max(1, mount!.clientHeight);
        const r = regionRef.current;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = h / 2;
        camera.bottom = -h / 2;
        camera.updateProjectionMatrix();

        uniforms.uScale0.value = (r.height * h) / 2; // the portrait is 2 units tall
        uniforms.uCenter0.value.set(0, (0.5 - r.top - r.height / 2) * h);
        uniforms.uScaleStage.value = h / 2;
        uniforms.uHalfW.value = w / 2;
        const il = illustrationLayout(w, h, illusAspect);
        uniforms.uScale2.value = il.scale;
        uniforms.uCenter2.value.set(il.centerX, il.centerY);
        uniforms.uSize0.value = dotSizeScale(uniforms.uScale0.value);
        uniforms.uSize2.value = dotSizeScale(il.scale);

        const vpAspect = w / h;
        if (built && Math.abs(vpAspect - coverAspect) / coverAspect > 0.02) rebuildCover(vpAspect);
        if (reduce && built) applyProgress(true);
      }

      // Reduced motion: no scrubbing. Progress is snapped by the hook; when the snapped state flips, the canvas
      // dips out, redraws the other settled state, and comes back.
      function applyProgress(force = false) {
        const p = currentProgress();
        uniforms.uToCurtain.value = p.toCurtain;
        uniforms.uOpen.value = p.open;
        if (!reduce) return;
        const key = `${p.toCurtain}|${p.open}`;
        if (!force && key === lastKey) return;
        const first = lastKey === "";
        lastKey = key;
        if (first) {
          draw();
          return;
        }
        const el = renderer.domElement;
        el.style.transition = "opacity 0.18s ease";
        el.style.opacity = "0";
        window.clearTimeout(dipTimer);
        dipTimer = window.setTimeout(() => {
          if (disposed) return;
          draw();
          el.style.opacity = "";
        }, 190);
      }

      layout();
      ro = new ResizeObserver(layout);
      ro.observe(mount);

      // Pointer -> portrait units. Stays far away (no push) until the first move.
      if (!reduce) {
        const onMove = (e: PointerEvent) => {
          const rect = mount.getBoundingClientRect();
          const px = e.clientX - rect.left - rect.width / 2;
          const py = rect.height / 2 - (e.clientY - rect.top);
          const c = uniforms.uCenter0.value;
          const s = uniforms.uScale0.value;
          uniforms.uMouse.value.set((px - c.x) / s, (py - c.y) / s);
        };
        const onLeave = () => uniforms.uMouse.value.set(9999, 9999);
        window.addEventListener("pointermove", onMove, { passive: true });
        document.addEventListener("pointerleave", onLeave);
        cleanups.push(() => {
          window.removeEventListener("pointermove", onMove);
          document.removeEventListener("pointerleave", onLeave);
        });
      }

      const start = { at: 0 };
      function loop() {
        raf = requestAnimationFrame(loop);
        if (reduce) {
          applyProgress(); // cheap: only draws when the snapped state changes
          return;
        }
        uniforms.uTime.value = (performance.now() - start.at) / 1000;
        applyProgress();
        draw();
      }

      const onLost = (e: Event) => {
        e.preventDefault();
        cancelAnimationFrame(raf);
        lostTimer = window.setTimeout(() => fallBackToGradient("StageScene: WebGL context lost"), 1500);
      };
      const onRestored = () => {
        window.clearTimeout(lostTimer);
        if (!built) return;
        start.at = performance.now();
        lastKey = "";
        loop();
      };
      renderer.domElement.addEventListener("webglcontextlost", onLost);
      renderer.domElement.addEventListener("webglcontextrestored", onRestored);
      cleanups.push(() => {
        renderer.domElement.removeEventListener("webglcontextlost", onLost);
        renderer.domElement.removeEventListener("webglcontextrestored", onRestored);
      });

      // Load both images -> sample -> build the three-homes point cloud.
      loadTimer = window.setTimeout(() => {
        if (!built && !disposed) fallBackToGradient("StageScene: images took too long to load");
      }, LOAD_TIMEOUT_MS);

      Promise.all([loadRaw(portraitSrc), loadRaw(illustrationSrc)])
        .then(([portrait, illus]) => {
          if (disposed) return;
          window.clearTimeout(loadTimer);
          const count = pointBudget(mount.clientWidth, mount.clientHeight, dpr);
          const c0 = samplePortrait(portrait.raw, count);
          inpaintRect(illus.raw, SPARKLE_RECT, SPARKLE_SOURCE_DX);
          const c2 = samplePortrait(illus.raw, count, Math.random, { liftFloor: ILLUSTRATION_LIFT });
          if (c0.count === 0) throw new Error("portrait has no foreground pixels");
          if (c2.count === 0) throw new Error("illustration has no foreground pixels");

          illusAspect = illus.aspect;
          pointCount = count;
          geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(c0.positions, 3));
          geometry.setAttribute("aColor0", new THREE.BufferAttribute(c0.colors, 3));
          geometry.setAttribute("aSeed", new THREE.BufferAttribute(c0.seeds, 1));
          geometry.setAttribute("aIllus", new THREE.BufferAttribute(c2.positions, 3));
          geometry.setAttribute("aColorIllus", new THREE.BufferAttribute(c2.colors, 3));
          built = true; // rebuildCover and layout() read this
          rebuildCover(Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight));
          layout(); // illustration layout depends on its aspect

          material = new THREE.ShaderMaterial({
            uniforms,
            vertexShader: STAGE_VERT,
            fragmentShader: STAGE_FRAG,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: THREE.NormalBlending,
          });
          const points = new THREE.Points(geometry, material);
          points.frustumCulled = false; // positions are animated in the shader
          scene.add(points);
          start.at = performance.now();
          lastKey = ""; // layout() may have drawn an empty scene in reduced motion; force the first real draw
          loop();
          setReady(true);
        })
        .catch((err) => {
          if (!disposed) fallBackToGradient(`StageScene: setup failed (${String(err)})`);
        });
    } catch (err) {
      fallBackToGradient(`StageScene: setup failed (${String(err)})`);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(lostTimer);
      window.clearTimeout(loadTimer);
      window.clearTimeout(dipTimer);
      ro?.disconnect();
      cleanups.forEach((fn) => fn());
      try {
        geometry?.dispose();
        material?.dispose();
        renderer.dispose();
        renderer.forceContextLoss(); // dispose() alone leaves the GPU context alive until garbage collection
        if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
      } catch {
        // already torn down
      }
    };
    // The images are fixed for the lifetime of the page; region changes are read through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portraitSrc, illustrationSrc]);

  return <div ref={mountRef} className={[styles.canvas, styles.photo].join(" ")} data-ready={ready} aria-hidden="true" />;
}
