# Scroll stage: portrait -> curtain -> "Who Am I" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In WebGL mode, replace the landing page and nav with one fixed, scroll-driven screen: the dot portrait dissolves into a navy dot curtain, the curtain is drawn aside to reveal Shaan's illustration, and a "Who Am I" panel appears.

**Architecture:** One Three.js canvas draws a single `THREE.Points` whose dots carry three positions and colours (portrait, curtain cover, illustration). A vertex shader mixes them from two weights (`uToCurtain`, `uOpen`) computed in JS from smoothed native scroll. Pure modules (sampler options, phase math, curtain generator) are unit-tested; the scene and page are verified in a real browser. DOM overlays (name card, About copy) fade from the same progress via CSS variables.

**Tech Stack:** Vite, React 18, TypeScript, SCSS modules, three@0.160, vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-scroll-curtain-design.md` (builds on `2026-12-16-landing-dots-design.md`)

## Global Constraints

- Branch `webgl-rework`. No new dependencies. Gradient mode (below 1920 px, no hardware WebGL, `?render=gradient`) stays exactly as today, including nav and the About page.
- WebGL mode only: `/` becomes the stage; `PageShell` is used with `bare` (no nav, no footer); sound toggle stays. Other routes still work by URL.
- One canvas, one `THREE.Points` draw, no second WebGL context while scrolling. Same guard pattern as `PortraitScene`: try/catch on renderer creation, `fallBackToGradient(reason)` on any failure (WebGL unavailable, image error, 8 s timeout, zero foreground, setup/render failure, context lost after 1.5 s), `ResizeObserver`, DPR capped at 1.5, full dispose plus `forceContextLoss()` on unmount.
- Point budget unchanged: `pointBudget(w, h, dpr)` = clamp(round(w*h*min(dpr,1.5)*0.06), 120000, 250000), shared by all three attribute sets. Background clear colour `0x05070c`. NormalBlending.
- Stage units: viewport height spans y in [-1, 1], x in [-vpAspect, vpAspect], up is +y. Image-space clouds (sampler output) are placed by per-cloud `uScale`/`uCenter` uniforms in CSS px.
- Phase windows (constants in `stageMath.ts`): card fades 0.00-0.10; dissolve to curtain 0.10-0.40; curtain opens 0.40-0.80; About panel 0.80-1.00. Spacer height 400 vh.
- Illustration: `public/hero/curtain.jpg` (1344x756, already committed). Exclude the sparkle mark at fractions x 0.897-0.930, y 0.81-0.87 (y measured from the top). Lift dark foreground pixels to a relative-luminance floor of 0.22.
- Illustration placement: fully visible ("contain"), anchored right, vertically centred.
- `?stage=<0..1>` freezes progress (deterministic screenshots/tests). `prefers-reduced-motion`: no scrub; settled portrait and settled illustration crossfade at p = 0.5; no pointer repel or shimmer.
- Commits end with: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01V42Ua2gXguoXJ7YJGsYfwq`.
- Sandbox: Node 22, so run tests with `npx vitest run`. Headless Chromium WebGL needs `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; earlier browser scripts are in the session scratchpad (`final.cjs`, `ctx.cjs`).

## Review Focus

1. Fast scroll, jump to the end, or reload mid-page (browser restores `scrollY`): progress is clamped, never NaN, and the frame matches `p` on first paint. (Task 2 tests `dampProgress` with dt = 0 and a huge dt; Task 5 reloads mid-scroll.)
2. Different aspect ratios (1920x1200, 2560x1440, 2560x1080): the illustration stays fully visible, anchored right, and the About text never overlaps the man. (Task 2 `illustrationLayout` tests; Task 5 screenshots at three sizes.)
3. `curtain.jpg` or `portrait.jpg` missing or 404: fall back to the gradient page, never a blank screen. (Task 4 browser check.)
4. Reduced motion: no scrubbing, crossfade only, content still readable. (Task 5.)
5. Leaving `/` for `/work` and coming back: the context is released and recreated (2 created / 2 lost over a round trip), scroll starts at the top, one canvas. (Task 5.)
6. Sparkle mark and dark curtain: no dots from the sparkle; curtain dots visible on near-black. (Task 1 tests; Task 4 screenshot.)

---

### Task 1: Sampler options (exclude rectangles, dark lift)

**Files:**
- Modify: `src/components/Scene/portrait/samplePortrait.ts`
- Test: `src/components/Scene/portrait/samplePortrait.test.ts`

**Interfaces:**
- Produces: `export interface Rect { x0: number; y0: number; x1: number; y1: number }` (fractions of the image, y measured from the top); `export interface SampleOptions { exclude?: Rect[]; liftFloor?: number }`; `export function liftDark(r: number, g: number, b: number, floor: number): [number, number, number]` (inputs and outputs 0..1; returns a colour whose luminance is at least `floor` by mixing toward white, unchanged when already bright enough); `samplePortrait(img, targetCount, rng = Math.random, opts?: SampleOptions)`.

- [ ] **Step 1: Write failing tests** (append to the existing file)
  - `liftDark(0.05, 0.08, 0.2, 0.22)` returns a colour with luminance (0.299r+0.587g+0.114b) >= 0.22 and each channel >= its input.
  - `liftDark(0.9, 0.8, 0.7, 0.22)` returns the input unchanged.
  - Image 10x10 of solid mid-grey-blue with `exclude: [{ x0: 0.5, y0: 0, x1: 1, y1: 1 }]`: every sampled `positions[3i]` is < 0 (all points in the left half, since x spans [-aspect, aspect]).
  - An `exclude` covering the whole image returns `count === 0`.
  - With `liftFloor: 0.5` on a dark foreground, every sampled colour has luminance >= 0.5; without the option colours equal the source pixels (existing tests stay green).

- [ ] **Step 2: Run and confirm failures**
  Run: `npx vitest run src/components/Scene/portrait/samplePortrait.test.ts`
  Expected: new tests FAIL (`liftDark` not exported / option ignored), old 8 pass.

- [ ] **Step 3: Implement** in `samplePortrait.ts`: a pixel inside any exclude rect is treated as background (weight 0); after picking a pixel, colour passes through `liftDark` when `opts.liftFloor` is set. Edge weighting stays computed from the unlifted, unexcluded image.

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/components/Scene/portrait/samplePortrait.test.ts`
  Expected: all PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/Scene/portrait/samplePortrait.ts src/components/Scene/portrait/samplePortrait.test.ts
  git commit -m "sampler: exclude rects and dark-colour lift"
  ```

---

### Task 2: Phase and smoothing math

**Files:**
- Create: `src/components/Scene/stage/stageMath.ts`
- Test: `src/components/Scene/stage/stageMath.test.ts`

**Interfaces:**
- Produces: `export const PHASE = { cardEnd: 0.1, dissolveEnd: 0.4, openEnd: 0.8 }` and `export const SPACER_VH = 400`; `export interface StageWeights { card: number; toCurtain: number; open: number; about: number }` (all 0..1); `export function stageWeights(p: number): StageWeights` (`card` 1->0 over 0-0.1; `toCurtain` 0->1 over 0.1-0.4; `open` 0->1 over 0.4-0.8; `about` 0->1 over 0.8-1.0; smoothstep-eased, input clamped, NaN treated as 0); `export function scrollProgress(scrollY: number, scrollHeight: number, viewportHeight: number): number` (clamped 0..1; 0 when the scrollable range is <= 0); `export function dampProgress(current: number, target: number, dt: number, response = 0.12): number` (critically-damped-style exponential follow; dt <= 0 returns `current`; huge dt returns `target`; result clamped 0..1); `export function parseStageOverride(search: string): number | null` (reads `stage` from a query string, clamps 0..1, null when absent or not a number); `export function illustrationLayout(vpW: number, vpH: number, imgAspect: number): { scale: number; centerX: number; centerY: number }` (CSS px: `scale` = px per image unit where image height spans [-1,1]; "contain" fit so the whole image is visible; anchored to the right edge; vertically centred; `centerX`/`centerY` are the image centre's offset from the viewport centre, y up).

- [ ] **Step 1: Write failing tests**
  - `stageWeights(0)` = card 1, others 0; `stageWeights(0.4)` = toCurtain 1, open 0; `stageWeights(0.8)` = open 1, about 0; `stageWeights(1)` = about 1, open 1, toCurtain 1, card 0; monotonic non-decreasing for toCurtain/open/about over 0..1 in steps of 0.01; `stageWeights(NaN)` equals `stageWeights(0)`; `stageWeights(-3)` and `(7)` clamp.
  - `scrollProgress(0, 4000, 1000)` = 0; `(3000, 4000, 1000)` = 1; `(1500, 4000, 1000)` = 0.5; `(0, 1000, 1000)` = 0; `(5000, 4000, 1000)` = 1.
  - `dampProgress(0.2, 0.8, 0)` = 0.2; `dampProgress(0.2, 0.8, 1e6)` = 0.8; `dampProgress(0, 1, 1/60)` is strictly between 0 and 1 and moves toward the target; never leaves [0,1]; repeated 120 steps at 1/60 gets within 0.01 of the target.
  - `parseStageOverride("?stage=0.5")` = 0.5; `"?stage=2"` = 1; `"?stage=abc"` and `""` = null.
  - `illustrationLayout(1920, 1080, 1344/756)`: image fills the viewport (`scale * 2 === 1080`, `centerX === 0`... right edge of image at the right edge of the viewport); `illustrationLayout(1920, 1200, 16/9)`: image width (`scale * 2 * aspect`) equals 1920 and it is vertically centred; `illustrationLayout(2560, 1080, 16/9)`: image right edge at the viewport right edge and its left edge is inside the viewport.

- [ ] **Step 2: Run and confirm failures**
  Run: `npx vitest run src/components/Scene/stage/stageMath.test.ts`
  Expected: FAIL (module missing).

- [ ] **Step 3: Implement** the functions above; pure, no DOM access.

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/components/Scene/stage/stageMath.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/Scene/stage/stageMath.ts src/components/Scene/stage/stageMath.test.ts
  git commit -m "stage: phase weights, scroll smoothing, illustration layout"
  ```

---

### Task 3: Curtain-cover point cloud

**Files:**
- Create: `src/components/Scene/stage/curtainCover.ts`
- Test: `src/components/Scene/stage/curtainCover.test.ts`

**Interfaces:**
- Consumes: `mulberry32` from `../portrait/samplePortrait`.
- Produces: `export interface CoverCloud { count: number; positions: Float32Array; colors: Float32Array }` (stage units, z = 0; colours 0..1); `export function curtainCover(count: number, vpAspect: number, rng?: () => number): CoverCloud`. Positions cover x in [-vpAspect, vpAspect], y in [-1, 1] uniformly; colours are a navy palette (blue channel >= red channel on average) modulated by vertical fold bands (sine of x with slow variation, light on fold crests and dark in troughs), brightness never below luminance 0.18 so dots read on near-black.

- [ ] **Step 1: Write failing tests**
  - Returns the requested `count`, arrays of length `3*count`; `count 0` returns empty arrays.
  - All x within [-vpAspect, vpAspect], all y within [-1, 1].
  - Deterministic: same seed gives identical output.
  - Mean blue > mean red; every dot's luminance >= 0.18.
  - Fold structure: splitting x into 64 bins, mean luminance per bin has a standard deviation > 0.03 (folds are visible, not flat).
  - Coverage: every one of 32 x-bins and 32 y-bins contains points (the curtain covers the whole screen).

- [ ] **Step 2: Run and confirm failures**
  Run: `npx vitest run src/components/Scene/stage/curtainCover.test.ts`
  Expected: FAIL (module missing).

- [ ] **Step 3: Implement** `curtainCover` (approach: pick x, y uniformly; fold phase = sum of two sines of x at different frequencies plus a small y-dependent drift; luminance from phase; navy base colour scaled by it; clamp to the 0.18 floor).

- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/components/Scene/stage/curtainCover.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/Scene/stage/curtainCover.ts src/components/Scene/stage/curtainCover.test.ts
  git commit -m "stage: procedural navy curtain cover cloud"
  ```

---

### Task 4: Stage shaders and scene

**Files:**
- Create: `src/components/Scene/stage/stageShaders.ts`, `src/components/Scene/stage/StageScene.tsx`
- Test: `src/components/Scene/stage/stageShaders.test.ts`
- Delete: `src/components/Scene/portrait/PortraitScene.tsx`, `src/components/Scene/portrait/portraitShaders.ts`, `src/components/Scene/portrait/portraitShaders.test.ts` (superseded; their guard pattern and eruption move into the new files)

**Interfaces:**
- Consumes: `samplePortrait` + `SampleOptions` (Task 1), `curtainCover` (Task 3), `illustrationLayout`, `parseStageOverride`, `StageWeights` (Task 2), `pointBudget`, `dotSizeScale` from `../portrait/portraitConfig`, `useRenderMode`.
- Produces: `export const STAGE_VERT: string`, `export const STAGE_FRAG: string`; `export interface StageProgress { toCurtain: number; open: number }`; `export default function StageScene(props: { portraitSrc: string; illustrationSrc: string; progressRef: React.MutableRefObject<StageProgress>; portraitRegion?: { top: number; height: number } })`.
- Shader contract: attributes `position` (portrait, image units), `aCover` (stage units), `aIllus` (image units), `aColor0`, `aColorCover`, `aColorIllus`, `aSeed`; uniforms `uTime`, `uToCurtain`, `uOpen`, `uDpr`, `uSizeScale`, `uMouse`, and per-space placement `uScale0`/`uCenter0` (portrait), `uScaleStage` (= viewport height / 2 in px; cover space), `uScale2`/`uCenter2` (illustration). Behaviour: at `uToCurtain = 0, uOpen = 0` the output equals the landing (eruption from the chest at `uTime` 0, shimmer, pointer repel); `uToCurtain` moves each dot from its portrait position to its cover position with a per-seed stagger, a swirl, and the ember tint mid-flight; `uOpen` squeezes the cover x toward the right edge with a fold ripple and moves the dot to its illustration position; at `uToCurtain = 1, uOpen = 1` the dot sits exactly at its illustration position in its illustration colour. Every literal `smoothstep(e0, e1, x)` has e0 < e1.

- [ ] **Step 1: Write the failing shader test** (`stageShaders.test.ts`): same two tests as the deleted `portraitShaders.test.ts`, run over `STAGE_VERT` and `STAGE_FRAG` (all literal smoothstep calls have edge0 < edge1; the regex guard confirms smoothstep is used).

- [ ] **Step 2: Run and confirm failure**
  Run: `npx vitest run src/components/Scene/stage/stageShaders.test.ts`
  Expected: FAIL (module missing).

- [ ] **Step 3: Implement `stageShaders.ts`** per the contract, reusing the landing's eruption constants (origin (0, -0.5), 2.2 s, 0.9 s stagger, shimmer 0.004, repel radius 0.18 / strength 0.06) and the fragment shader's `1.0 - smoothstep(0.15, 0.5, d)` edge.

- [ ] **Step 4: Implement `StageScene.tsx`**: load both images (canvas, <= 1024 px long edge) with the 8 s timeout; sample the portrait with `pointBudget`, the illustration with `{ exclude: [{ x0: 0.897, y0: 0.81, x1: 0.930, y1: 0.87 }], liftFloor: 0.22 }` and the same count, and the cover with `curtainCover(count, vpAspect)`; upload as one `THREE.Points`; each frame copy `progressRef.current` into `uToCurtain`/`uOpen`; `?stage=` override via `parseStageOverride(location.search)` replaces them; on resize recompute `uScale0`/`uCenter0` (as the landing did), `uScaleStage`, and `uScale2`/`uCenter2` from `illustrationLayout`, and rebuild the cover cloud if `vpAspect` changed by more than 2 percent; reduced motion draws once at `uTime = 10` and redraws on resize and on progress change, mapping progress through a crossfade at 0.5 (below: settled portrait, above: settled illustration); pointer repel only when motion is allowed; cleanup order and context-loss handling copied from the deleted `PortraitScene`.

- [ ] **Step 5: Delete the superseded files and run unit tests + type check**
  Run: `git rm src/components/Scene/portrait/PortraitScene.tsx src/components/Scene/portrait/portraitShaders.ts src/components/Scene/portrait/portraitShaders.test.ts && npx vitest run && npx tsc -p tsconfig.json --noEmit`
  Expected: tests PASS; tsc fails only on `HomePage.tsx` still importing `PortraitScene` (fixed in Task 5), so commit after Task 5 if tsc is red, otherwise commit now. (If you commit red, ledger it.)

- [ ] **Step 6: Commit**
  ```bash
  git add -A src/components/Scene/stage src/components/Scene/portrait
  git commit -m "stage: shader-morph scene (portrait -> curtain -> illustration)"
  ```

---

### Task 5: Scroll hook, page integration, docs, browser verification

**Files:**
- Create: `src/hooks/useStageScroll.ts`
- Modify: `src/pages/HomePage.tsx`, `src/pages/HomePage.module.scss`, `readme_dev.md`

**Interfaces:**
- Consumes: `stageWeights`, `scrollProgress`, `dampProgress`, `parseStageOverride`, `SPACER_VH` (Task 2); `StageScene`, `StageProgress` (Task 4); `useData`, `useRenderMode`, `useTypewriter`.
- Produces: `export function useStageScroll(containerRef: React.RefObject<HTMLElement>, progressRef: React.MutableRefObject<StageProgress>): void` — listens to native scroll and resize, follows the target with `dampProgress` in a rAF loop, writes `progressRef.current` (`toCurtain`, `open`) and sets CSS variables `--stage-card` and `--stage-about` (0..1) on `containerRef.current`; honours `?stage=` (frozen); under reduced motion applies no damping and snaps `toCurtain`/`open` to 0 or 1 at 0.5; stops its rAF loop and removes listeners on unmount; resets `window.scrollTo(0, 0)` on mount.
- `HomePage`: when `mode === "gradient"` render exactly today's markup. When `mode === "webgl"` render `<PageShell bare ... scene={<StageScene portraitSrc="/hero/portrait.jpg" illustrationSrc="/hero/curtain.jpg" progressRef={...} />} sceneKey="blackhole" theme="home" scrim="edge">` containing: a spacer of `SPACER_VH` vh; a fixed hero card overlay (existing name/typewriter/social markup, opacity from `--stage-card`, `pointer-events: none` once it is below 0.05); a fixed left-side "Who Am I" panel (heading + `info.personal.about_me` paragraphs, opacity from `--stage-about`, `pointer-events: none` below 0.05). Heading text "Who Am I".

- [ ] **Step 1: Implement `useStageScroll.ts`** per the contract. (Its logic is the already-tested pure functions plus DOM wiring; it is verified in the browser in Step 6.)

- [ ] **Step 2: Rework `HomePage.tsx`** with the two branches above, moving the shared card markup into one inner component used by both branches so links and icons exist once. Remove the `scrim`-less `Nav` by using `bare`.

- [ ] **Step 3: Style** in `HomePage.module.scss` inside the existing `:global([data-mode="webgl"])` block: spacer, fixed overlays, About panel in the left half (about 44 vw wide, vertically centred, light text, the About copy fits at 1920x1080 and 2560x1440 without internal scrolling; reduce font size with `clamp` as needed), heading style matching the name's weight.

- [ ] **Step 4: Run unit tests, type check, build**
  Run: `npx vitest run && npx tsc -p tsconfig.json --noEmit && npx vite build`
  Expected: all PASS / no errors.

- [ ] **Step 5: Update `readme_dev.md`**: scenes table row for `/` (stage), a "Scroll stage (WebGL mode)" subsection (phases, constants, `?stage=`, swapping `public/hero/curtain.jpg` and the sparkle exclude rect, adding future frames), and note the interim unreachability of Work/Education/Projects/Skills in WebGL mode.

- [ ] **Step 6: Browser verification** (headless Chromium with the SwiftShader flags; start `npx vite --port 5173` yourself and stop only that process afterwards). Expected for every check: one `<canvas>`, no unexpected console errors (the Google Fonts 403 and the nav `stop-color` warning are pre-existing noise), no horizontal scroll.
  - Screenshots with `?stage=` at 0, 0.25, 0.6, 0.85, 1 at 1920x1080, then 0 and 1 at 2560x1440 and 1920x1200. Read each: 0 = landing with card; 0.25 = dots flowing into navy folds, card gone; 0.6 = curtain gathered to the right with the man forming; 1 = illustration in dots on near-black with the "Who Am I" panel left and no overlap with the man; no sparkle mark; curtain dots visible.
  - Real scrolling: set `window.scrollTo` to the bottom, wait, confirm the same look as `?stage=1`; scroll back to 0 and confirm the landing returns (reversible); reload with the page scrolled halfway and confirm the first paint matches its scroll position.
  - Reduced motion (`prefers-reduced-motion: reduce`): no scrub, crossfade between settled portrait and settled illustration around the middle of the scroll.
  - Missing assets: route-block `/hero/curtain.jpg` (then `/hero/portrait.jpg`) and confirm the gradient landing appears with no blank screen.
  - `?render=gradient` and a 1280 px-wide window: the old landing, nav and About page are unchanged.
  - Context accounting (adapt `ctx.cjs`): go `/` -> `/work` -> `/`; expect 2 contexts created / 2 lost, one canvas at the end, scroll at the top.

- [ ] **Step 7: Commit and push**
  ```bash
  git add -A src readme_dev.md
  git commit -m "landing: scroll-driven stage (portrait -> curtain -> Who Am I), no nav in WebGL mode"
  git push origin webgl-rework
  ```
  Expected: push succeeds.
