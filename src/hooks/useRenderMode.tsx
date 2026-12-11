import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

/**
 * "webgl"    — full desktop viewport (1080p and up, see FULL_DESKTOP_QUERY) AND
 *              hardware-accelerated WebGL: pages get the Three.js photo backgrounds.
 * "gradient" — everything else (laptops, tablets, phones, small windows, or no usable
 *              WebGL): pages get the flat light/dark gradient themes.
 */
export type RenderMode = "webgl" | "gradient";

const STORAGE_KEY = "portfolio.render-mode";

/** 1080p (1920 CSS px wide) and up — 1440p, 4K and beyond. Reactive: resizing the window switches mode. */
export const FULL_DESKTOP_QUERY = "(min-width: 1920px)";

function subscribeViewport(onChange: () => void) {
  const mq = window.matchMedia(FULL_DESKTOP_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const isFullDesktop = () => window.matchMedia(FULL_DESKTOP_QUERY).matches;
const serverSnapshot = () => false;

// Software rasterisers — WebGL "works" on these but at a crawl, which is exactly
// the "hardware acceleration is off" situation the gradient themes exist for.
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

let cachedSupport: boolean | undefined;

/** True only when a hardware-accelerated WebGL context can be created. Cached. */
export function detectWebGL(): boolean {
  if (cachedSupport !== undefined) return cachedSupport;
  cachedSupport = false;
  try {
    const canvas = document.createElement("canvas");
    // failIfMajorPerformanceCaveat makes Chromium/Firefox refuse software-only contexts.
    const attrs: WebGLContextAttributes = { failIfMajorPerformanceCaveat: true };
    const gl = (canvas.getContext("webgl2", attrs) || canvas.getContext("webgl", attrs)) as WebGLRenderingContext | WebGL2RenderingContext | null;
    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
      cachedSupport = !SOFTWARE_RENDERER.test(renderer);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    cachedSupport = false;
  }
  return cachedSupport;
}

/**
 * `?render=gradient` forces the gradient themes (remembered for the tab so it survives client-side
 * navigation); `?render=auto` clears the override. `?render=webgl` skips the GPU check but still
 * needs a full-desktop viewport — small screens never get WebGL.
 */
function initialPreference(): "auto" | RenderMode {
  try {
    const param = new URLSearchParams(window.location.search).get("render");
    if (param === "auto") sessionStorage.removeItem(STORAGE_KEY);
    else if (param === "gradient" || param === "webgl") sessionStorage.setItem(STORAGE_KEY, param);
    const forced = sessionStorage.getItem(STORAGE_KEY);
    if (forced === "gradient" || forced === "webgl") return forced;
  } catch {
    // storage / URL access can be blocked — fall through to detection
  }
  return "auto";
}

interface RenderModeValue {
  mode: RenderMode;
  /** Called by a scene when WebGL dies after detection said it was fine. */
  fallBackToGradient: (reason?: string) => void;
}

const RenderModeContext = createContext<RenderModeValue | null>(null);

export function RenderModeProvider({ children }: { children: ReactNode }) {
  const [preference] = useState(initialPreference);
  // Set when a scene reports WebGL died at runtime; sticks for the rest of the session.
  const [failed, setFailed] = useState(false);
  const fullDesktop = useSyncExternalStore(subscribeViewport, isFullDesktop, serverSnapshot);

  const webglOk = preference === "webgl" || (preference === "auto" && detectWebGL());
  const mode: RenderMode = fullDesktop && webglOk && !failed ? "webgl" : "gradient";

  const fallBackToGradient = useCallback((reason?: string) => {
    console.warn("Switching to gradient themes.", reason ?? "");
    setFailed(true);
  }, []);

  const value = useMemo(() => ({ mode, fallBackToGradient }), [mode, fallBackToGradient]);
  return <RenderModeContext.Provider value={value}>{children}</RenderModeContext.Provider>;
}

export function useRenderMode(): RenderModeValue {
  const ctx = useContext(RenderModeContext);
  if (!ctx) throw new Error("useRenderMode must be used within a RenderModeProvider");
  return ctx;
}
