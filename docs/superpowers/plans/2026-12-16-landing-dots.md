# Landing: spinning SB loader + dot-portrait hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the starfield loader with a spinning SB logo and replace the black-hole landing with Shaan's illustrated portrait drawn as true-colour dots, with the existing name/typewriter/icons card below it.

**Architecture:** A pure sampler turns the portrait pixels into a weighted point cloud (position, colour, seed). A new Three.js `PortraitScene` (same guard pattern as `PhotoScene`) uploads it as `THREE.Points` and a vertex shader animates eruption, shimmer and pointer repel from uniforms. `HomePage` swaps its scene and re-lays out the card; `Loader` is rewritten around two small pure timing functions.

**Tech Stack:** Vite, React 18, TypeScript, SCSS modules, three@0.160, vitest (new, dev-only, for the pure modules).

**Spec:** `docs/superpowers/specs/2026-12-16-landing-dots-design.md`

## Global Constraints

- No new runtime dependencies; `vitest` is the only addition and is a devDependency.
- Dots render only in `mode === "webgl"` (1920 px wide and up, hardware WebGL). Gradient mode landing stays exactly as today.
- Follow the `PhotoScene` guard pattern: try/catch around renderer creation, `fallBackToGradient(reason)` on any failure, context-loss handling, `ResizeObserver`, DPR capped at 1.5, full dispose on unmount.
- `prefers-reduced-motion`: static settled dot portrait (no eruption, shimmer or pointer), no spin in the loader.
- Dots only. No reveal button, no photo mode, no page transitions in this slice.
- True-colour dots: each dot takes its colour from the sampled pixel. White background is dropped. Background colour `0x05070c`.
- Name, typewriter words, email and links keep coming from `info.json` via `useData()`; the card's content and links do not change.
- Point count: `clamp(round(w*h*min(dpr,1.5)*0.06), 120000, 250000)`. Eruption 2.2 s, per-point delay up to 0.9 s, origin at the chest. Loader about 2 s.
- Portrait asset: `public/hero/portrait.jpg` (copied from `/mnt/user-data/attachments/394f28df-e10a-5a14-9ac2-db472d93607d/21327c59-image.jpg`).
- Commits end with the two attribution lines from the session reminder (`Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01V42Ua2gXguoXJ7YJGsYfwq`).

## Review Focus

1. Portrait missing, 404, or all-background (no foreground pixels): landing falls back to the gradient page, never a blank screen. (Task 1 sampler returns 0 points; Task 2 treats 0 points and image errors as failure; Task 5 checks it in a browser.)
2. More requested points than foreground pixels: no visible grid or stacked duplicates. (Task 1 test.)
3. Pointer never moves, window is resized, or DPR changes: no NaNs, portrait stays fitted and centred in its region. (Task 2 browser checks; Task 5 at two viewport sizes.)
4. Navigating away from the landing and back, or React double-mounting in dev: exactly one canvas, no leaked contexts, no console errors. (Task 2 browser check.)
5. Loader unmounted mid-spin, or re-rendered: `onDone` fires exactly once and the animation frame is cancelled. (Task 4.)

---

### Task 1: Portrait point sampler (+ test runner, portrait asset)

**Files:**
- Create: `src/components/Scene/portrait/samplePortrait.ts`, `src/components/Scene/portrait/samplePortrait.test.ts`, `public/hero/portrait.jpg`
- Modify: `package.json` (add `"test": "vitest run"`, devDependency `vitest`), `vite.config.ts` (import `defineConfig` from `vitest/config`, add `test: { environment: "node" }`)

**Interfaces:**
- Produces:
  - `interface RawImage { data: Uint8ClampedArray; width: number; height: number }` (RGBA, row-major)
  - `interface PointCloud { count: number; positions: Float32Array; colors: Float32Array; seeds: Float32Array; aspect: number }` — `positions` is x,y,z triplets with z = 0; the image height spans y in [-1, 1] (up is +y) and x spans [-aspect, aspect]; `colors` is r,g,b in 0..1; `seeds` in [0, 1).
  - `samplePortrait(img: RawImage, targetCount: number, rng?: () => number): PointCloud`
  - `mulberry32(seed: number): () => number`

- [ ] **Step 1: Install and wire vitest.** Run `yarn add -D vitest`, add the `test` script, switch `vite.config.ts` to `vitest/config`. Copy the portrait to `public/hero/portrait.jpg`.
- [ ] **Step 2: Write the failing tests** in `samplePortrait.test.ts`, using a local `makeImage(w, h, fill: (x, y) => [r, g, b, a])` helper:
  - `returns no points for an all-white image`: `count === 0`, `positions.length === 0`.
  - `returns no points for a fully transparent image`: same assertions.
  - `returns exactly targetCount points when a foreground exists`: 64×64 white with a 16×16 red square, target 5000 → `count === 5000`, `positions.length === 15000`, `colors.length === 15000`, `seeds.length === 5000`, `aspect === 1`.
  - `keeps points inside the foreground and takes its colour`: red square on pixels 24..40 of 64 → every `|x| <= 0.25 + 1e-6` and `|y| <= 0.25 + 1e-6`; every colour has `r > 0.9`, `g < 0.1`, `b < 0.1`.
  - `weights saturated pixels above pale ones`: left half `[255,0,0,255]`, right half `[230,200,200,255]` → left-half point count `> 2 ×` right-half count.
  - `is deterministic for a seeded rng`: two calls with `mulberry32(1)` produce equal `positions`.
  - `spreads points when targetCount exceeds foreground pixels`: 2×2 all red, target 1000 → more than 900 distinct `(x, y)` pairs.
  - `maps image top to +y and keeps aspect`: 100×50, only the top row red → `aspect === 2`, all `y > 0`, all `|x| <= 2`.
- [ ] **Step 3: Run `yarn test` and confirm every test fails** (module not found).
- [ ] **Step 4: Implement `samplePortrait` and `mulberry32` in `samplePortrait.ts`.** Weights, as decided in the spec: a pixel is background (weight 0) if `alpha < 16` or (`min(r,g,b) >= 235` and `max-min <= 20`); otherwise `w = 0.4 + 2.0*saturation + 3.0*edge`, where `saturation = (max-min)/max` and `edge` is the Sobel gradient magnitude of luminance normalised to 0..1. Build a cumulative-weight table and binary-search it per point; add sub-pixel jitter inside the chosen pixel so duplicates never stack.
- [ ] **Step 5: Run `yarn test`; all pass.**
- [ ] **Step 6: Commit** (`add portrait point sampler and test runner`), adding exactly the files listed above plus `yarn.lock`.

### Task 2: PortraitScene wired into the landing

**Files:**
- Create: `src/components/Scene/portrait/portraitConfig.ts`, `src/components/Scene/portrait/portraitConfig.test.ts`, `src/components/Scene/portrait/portraitShaders.ts`, `src/components/Scene/portrait/PortraitScene.tsx`
- Modify: `src/pages/HomePage.tsx` (use `PortraitScene` in place of `BlackHoleScene`; leave `BlackHoleScene.tsx` itself in the repo)

**Interfaces:**
- Consumes: `samplePortrait`, `PointCloud` (Task 1); `useRenderMode().fallBackToGradient`.
- Produces:
  - `pointBudget(width: number, height: number, dpr: number): number` in `portraitConfig.ts`
  - `PORTRAIT_VERT: string`, `PORTRAIT_FRAG: string` in `portraitShaders.ts`
  - `interface PortraitSceneProps { src: string; region?: { top: number; height: number } }` — `region` is fractions of the viewport (default `{ top: 0.1, height: 0.58 }`): the portrait's height fits `region.height`, horizontally centred, vertically centred in the region.
  - `export default function PortraitScene(props: PortraitSceneProps): JSX.Element`

- [ ] **Step 1: Write the failing test** `portraitConfig.test.ts`: `pointBudget(1920, 1080, 1) === 124416`; `pointBudget(3840, 2160, 2) === 250000` (DPR capped at 1.5, then clamped); `pointBudget(300, 300, 1) === 120000`.
- [ ] **Step 2: Run `yarn test`, confirm it fails; implement `pointBudget`; run again, confirm it passes.**
- [ ] **Step 3: Implement the shaders in `portraitShaders.ts`.** Attributes `position` (target xy), `aColor`, `aSeed`; uniforms `uTime` (s), `uScale` (CSS px per portrait unit), `uCenter` (px offset of the portrait centre from the viewport centre), `uRes` (px), `uDpr`, `uMouse` (portrait units; far off-screen until the pointer moves). Vertex: each point leaves the chest origin `(0, -0.5)` with a noise swirl, arrives at its target by `easeOutCubic` over 2.2 s after a delay of `aSeed * 0.9` s; then shimmer (amplitude 0.004 units) and pointer repel (radius 0.18, strength 0.06, smooth falloff). Point size `1.6 * uDpr * (0.8 + 0.6 * aSeed)`. Fragment: soft round dot from `gl_PointCoord`, true colour, additive blending.
- [ ] **Step 4: Implement `PortraitScene.tsx`** following `PhotoScene.tsx`'s lifecycle: load `src` into an `Image`, draw it to an offscreen canvas capped at 1024 px on the long edge, call `samplePortrait(..., pointBudget(w, h, dpr))`, build a `THREE.Points` with the shaders, orthographic camera in pixel units, clear colour `0x05070c`. Image error, timeout (8 s) or `count === 0` calls `fallBackToGradient`. `ResizeObserver` recomputes `uScale`/`uCenter`/`uRes`. Pointer listener only when motion is allowed. Reduced motion: set `uTime` to 10, draw once, redraw on resize only.
- [ ] **Step 4b: In `HomePage.tsx`**, pass `<PortraitScene src="/hero/portrait.jpg" />` as `scene`; keep `sceneKey="blackhole"` (audio unchanged).
- [ ] **Step 5: Verify.** `yarn build` passes. With `yarn dev` running, a Playwright script kept in the scratchpad (not committed) opens `http://localhost:5173/?render=webgl` at 1920×1080, waits for a `canvas` plus 4 s after the old loader ends, and screenshots. Expected: a recognisable dot portrait in true colour (blue shirt, orange/yellow splash), no white box. Then click a nav link and go back: exactly one `canvas` in the DOM and no console errors.
- [ ] **Step 6: Commit** (`add dot portrait scene to landing`).

### Task 3: Landing layout — card below the portrait

**Files:**
- Modify: `src/pages/HomePage.tsx` (markup only if needed), `src/pages/HomePage.module.scss`

**Interfaces:**
- Consumes: `PortraitScene` region default from Task 2.

- [ ] **Step 1: Restyle the WebGL-mode card** (default, non-`[data-mode="gradient"]` rules only): hero content bottom-centred, card centred below the portrait, compact padding, name sized so the card ends above the footer pill. Gradient-mode rules stay untouched.
- [ ] **Step 2: Verify at 1920×1080 and 2560×1440** with the scratchpad screenshot script: the card does not overlap the portrait or the footer; name, typewriter and all four icons are visible and focusable. Then `?render=gradient` at 1920×1080: identical to before this task.
- [ ] **Step 3: Commit** (`lay out landing card below the portrait`).

### Task 4: Spinning SB loader

**Files:**
- Create: `src/components/Loader/loaderMath.ts`, `src/components/Loader/loaderMath.test.ts`, `public/logo-sb.svg` (placeholder vector badge with an "Sb" monogram; to be replaced by Shaan's real high-resolution logo at the same path)
- Modify: `src/components/Loader/Loader.tsx`, `src/components/Loader/Loader.module.scss`

**Interfaces:**
- Produces:
  - `LOADER_MS = 2000`
  - `spinAngle(elapsed: number, duration: number): number` — radians, two full turns over `duration` with ease-in-out, clamped at both ends
  - `ringProgress(elapsed: number, duration: number): number` — linear, clamped to 0..1
  - `Loader({ onDone }: { onDone: () => void })` — unchanged props

- [ ] **Step 1: Write the failing tests:** `spinAngle(0, 2000) === 0`; `spinAngle(2000, 2000) === 4 * Math.PI`; `spinAngle(5000, 2000) === 4 * Math.PI`; `spinAngle(1000, 2000) === 2 * Math.PI` (ease-in-out is symmetric); `ringProgress(-5, 2000) === 0`; `ringProgress(1000, 2000) === 0.5`; `ringProgress(9999, 2000) === 1`.
- [ ] **Step 2: Run, confirm failure; implement; run, confirm pass.**
- [ ] **Step 3: Rewrite `Loader.tsx`:** dark background, centred logo `<img src="/logo-sb.svg">` (falls back to `/logo.png` on error) rotated by `spinAngle` through a ref in a `requestAnimationFrame` loop, a thin SVG ring whose stroke follows `ringProgress`, then the existing fade-out (`leaving` class, 650 ms) and exactly one `onDone` call. Keep `setScene("space")`. Warm the portrait with `new Image().src = "/hero/portrait.jpg"`. Reduced motion: no spin, 600 ms total. Cancel the frame and timers on unmount. Leave `info.loader` in `info.json` untouched.
- [ ] **Step 4: Verify.** `yarn build` passes. In the browser: spin is visible and eases in and out, the ring completes, the landing appears. Unmounting early (navigate with the dev server mid-load) logs no errors; with Playwright `reducedMotion: "reduce"` the logo does not rotate.
- [ ] **Step 5: Commit** (`replace loader with spinning SB logo`).

### Task 5: Docs and whole-branch verification

**Files:**
- Modify: `readme_dev.md` (short "Landing page" section: how the dots work, where `public/hero/portrait.jpg` and `public/logo-sb.svg` live and how to swap them, `?render=gradient` / `?render=webgl`, `yarn test`)

- [ ] **Step 1: Run `yarn test` and `yarn build`; both pass.**
- [ ] **Step 2: Browser pass** with the scratchpad script: full flow at 1920×1080 and 2560×1440 (loader → eruption → settled portrait); `?render=gradient` landing unchanged; reduced motion shows the settled portrait with no eruption; simulated WebGL failure (override `HTMLCanvasElement.prototype.getContext` to return `null` via `addInitScript`) ends on the gradient landing, not a blank page; a missing portrait (request to `/hero/portrait.jpg` aborted) does the same.
- [ ] **Step 3: Commit** (`document the landing page`), then report screenshots to Shaan.
