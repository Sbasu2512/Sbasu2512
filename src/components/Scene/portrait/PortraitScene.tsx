import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useRenderMode } from "@/hooks/useRenderMode";
import { samplePortrait } from "./samplePortrait";
import { pointBudget, dotSizeScale } from "./portraitConfig";
import { PORTRAIT_VERT, PORTRAIT_FRAG } from "./portraitShaders";
import styles from "../Scene.module.scss";

export interface PortraitSceneProps {
  /** Portrait image, served from /public. */
  src: string;
  /** Where the portrait sits, as fractions of the viewport. Its height fits `height`, centred in the region. */
  region?: { top: number; height: number };
}

const DEFAULT_REGION = { top: 0.1, height: 0.58 };
const MAX_SAMPLE_EDGE = 1024;
const LOAD_TIMEOUT_MS = 8000;
const SETTLED_TIME = 10; // seconds — far past the eruption, so reduced-motion draws the finished portrait

/**
 * The landing hero: Shaan's portrait as a cloud of true-colour dots that erupt from the chest,
 * settle, shimmer, and drift away from the pointer. Same guard pattern as PhotoScene: any WebGL
 * or image failure drops the site to the gradient themes instead of leaving a blank page.
 */
export default function PortraitScene({ src, region = DEFAULT_REGION }: PortraitSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const regionRef = useRef(region);
  regionRef.current = region;
  const [ready, setReady] = useState(false);
  const { fallBackToGradient } = useRenderMode();

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
    } catch (err) {
      fallBackToGradient(`PortraitScene: WebGL unavailable (${String(err)})`);
      return;
    }

    let disposed = false;
    let raf = 0;
    let lostTimer = 0;
    let loadTimer = 0;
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

      const uniforms = {
        uTime: { value: reduce ? SETTLED_TIME : 0 },
        uScale: { value: 1 },
        uDpr: { value: dpr },
        uSizeScale: { value: 1 },
        uCenter: { value: new THREE.Vector2(0, 0) },
        uMouse: { value: new THREE.Vector2(9999, 9999) }, // far away until the pointer moves
      };

      let built = false;
      const draw = () => {
        try {
          renderer.render(scene, camera);
        } catch (err) {
          cancelAnimationFrame(raf);
          fallBackToGradient(`PortraitScene: render failed (${String(err)})`);
        }
      };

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
        uniforms.uScale.value = (r.height * h) / 2; // the portrait is 2 units tall
        uniforms.uSizeScale.value = dotSizeScale(uniforms.uScale.value);
        uniforms.uCenter.value.set(0, (0.5 - r.top - r.height / 2) * h);
        if (reduce && built) draw();
      }
      layout();
      ro = new ResizeObserver(layout);
      ro.observe(mount);

      // Pointer → portrait units. Stays far away (no push) until the first move.
      if (!reduce) {
        const onMove = (e: PointerEvent) => {
          const rect = mount.getBoundingClientRect();
          const px = e.clientX - rect.left - rect.width / 2;
          const py = rect.height / 2 - (e.clientY - rect.top);
          const c = uniforms.uCenter.value;
          const s = uniforms.uScale.value;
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
        uniforms.uTime.value = (performance.now() - start.at) / 1000;
        draw();
      }

      const onLost = (e: Event) => {
        e.preventDefault();
        cancelAnimationFrame(raf);
        lostTimer = window.setTimeout(() => fallBackToGradient("PortraitScene: WebGL context lost"), 1500);
      };
      const onRestored = () => {
        window.clearTimeout(lostTimer);
        if (!built) return;
        if (reduce) draw();
        else {
          start.at = performance.now();
          loop();
        }
      };
      renderer.domElement.addEventListener("webglcontextlost", onLost);
      renderer.domElement.addEventListener("webglcontextrestored", onRestored);
      cleanups.push(() => {
        renderer.domElement.removeEventListener("webglcontextlost", onLost);
        renderer.domElement.removeEventListener("webglcontextrestored", onRestored);
      });

      // Load → sample → build the point cloud.
      loadTimer = window.setTimeout(() => {
        if (!built && !disposed) fallBackToGradient(`PortraitScene: ${src} took too long to load`);
      }, LOAD_TIMEOUT_MS);

      const image = new Image();
      image.onerror = () => {
        if (!disposed) fallBackToGradient(`PortraitScene: could not load ${src}`);
      };
      image.onload = () => {
        if (disposed) return;
        window.clearTimeout(loadTimer);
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
          const cloud = samplePortrait(ctx.getImageData(0, 0, cw, ch), pointBudget(mount.clientWidth, mount.clientHeight, dpr));
          if (cloud.count === 0) throw new Error("portrait has no foreground pixels");

          geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
          geometry.setAttribute("aColor", new THREE.BufferAttribute(cloud.colors, 3));
          geometry.setAttribute("aSeed", new THREE.BufferAttribute(cloud.seeds, 1));
          material = new THREE.ShaderMaterial({
            uniforms,
            vertexShader: PORTRAIT_VERT,
            fragmentShader: PORTRAIT_FRAG,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: THREE.NormalBlending,
          });
          const points = new THREE.Points(geometry, material);
          points.frustumCulled = false; // positions are animated in the shader
          scene.add(points);
          built = true;
          start.at = performance.now();
          if (reduce) draw();
          else loop();
          setReady(true);
        } catch (err) {
          fallBackToGradient(`PortraitScene: setup failed (${String(err)})`);
        }
      };
      image.src = src;
    } catch (err) {
      fallBackToGradient(`PortraitScene: setup failed (${String(err)})`);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(lostTimer);
      window.clearTimeout(loadTimer);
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
    // The portrait is fixed for the lifetime of the page; region changes are read through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  return <div ref={mountRef} className={[styles.canvas, styles.photo].join(" ")} data-ready={ready} aria-hidden="true" />;
}
