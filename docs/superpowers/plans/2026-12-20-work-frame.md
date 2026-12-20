# Work frame (scroll stage) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After "Who Am I", scrolling dissolves the About illustration's dots into the work illustration (Shaan at his desk, art on the left) and steps through the work experience, one role at a time, on the right.

**Architecture:** Extend the existing stage: each dot gets a fourth home (`aWork`, `aColorWork`); a new uniform `uWork` (0..1) morphs illustration -> work illustration in the vertex shader; `stageMath` gains the new phase windows, per-role fade weights and reduced-motion states; `useStageScroll` publishes role weights as CSS variables; `HomePage` renders the roles panel from `info.work_experience`.

**Tech Stack:** Vite, React 18, TypeScript, SCSS modules, three@0.160, vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-work-frame-design.md` (builds on `2026-12-17-scroll-curtain-design.md` and its plan)

## Global Constraints

- Branch `webgl-rework`. No new dependencies. Gradient mode, the old Work page and nav are unchanged. WebGL mode only.
- Phase windows (constants in `stageMath.ts`, fractions of scroll, spacer `SPACER_VH = 1000`): `cardEnd 0.04`; `dissolveEnd 0.16`; `openEnd 0.32`; About in `0.32-0.38`, About out `0.50-0.54`; work morph `0.50-0.62`; roles region `0.62-1.00`, `n` equal steps with n = `info.work_experience.length` (data-driven, currently 5).
- Roles: fade out then fade in; at any `p` at most one role weight is above 0.5 and the sum of all role weights is <= 1; weights are 0 before the morph ends minus a short lead-in (role 0 reaches 1 by `p = 0.62`, rising over `0.58-0.62`); the last role stays at 1 through `p = 1`.
- Work illustration: `public/hero/work.jpg` (1344x756, committed with the spec). Paint over the sparkle at fractions x 0.889-0.932, y 0.805-0.878 with `inpaintRect(raw, rect, 0.04)`; **no `liftFloor`** for it (the About illustration keeps 0.22). Fit fully visible, anchored **left**, vertically centred.
- Roles panel: starts at 57 vw, about 36 vw wide, light text with soft shadow, sized from `min(vw, vh)` like the About panel; `visibility: hidden` when faded out; shows company, position, `start - end`, location, `Client: X` only when `client` is non-null, the responsibilities paragraph, and a counter `i / n`.
- Reduced motion: no scrub; discrete states: p < 0.25 landing, 0.25 <= p < 0.5 About, p >= 0.5 Work with the role chosen by `n` equal steps over 0.5-1.0.
- Same guard pattern as before: failures call `fallBackToGradient`, no rebuild on resize, forceContextLoss on unmount. Every literal `smoothstep(e0, e1, x)` in shaders has e0 < e1.
- Commits end with: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01V42Ua2gXguoXJ7YJGsYfwq`.
- Sandbox: Node 22, run tests with `npx vitest run`. Headless Chromium needs `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; earlier browser scripts live in the session scratchpad (`stage.cjs`, `verify2.cjs`, `ctx2.cjs`, `focus.cjs`, `resize.cjs`, `early.cjs`, `cov.py`); use `?render=webgl&stage=<p>` and wait about 10 s for the eruption to settle before screenshots. Start your own `npx vite --port 5173` and stop only that process.

## Review Focus

1. Roles never overlap: at any scroll position at most one role is readable; during a change the text dips out then in. (Task 1 weight tests; Task 3 screenshots at a boundary.)
2. Legibility on the right: the dark painting's sparse dots must not wash out the roles panel; text contrast holds at 1920x1080 and 2560x1440. (Task 3 screenshots.)
3. Aspect ratios 1920x1200 and 2560x1080: the art stays fully visible, anchored left; the panel never overlaps the monitor/figure. (Task 1 `illustrationLayout` anchor tests; Task 3 screenshots.)
4. Jump/reload: jumping to p = 1 or reloading at p = 0.8 shows the last role with the work art, not a half-morphed state; no NaN. (Task 1 tests; Task 3 browser.)
5. Missing `work.jpg` falls back to the gradient site; resize still creates 0 GPU buffers; overlays hidden at the wrong phases are not focusable. (Task 2/3 browser.)
6. The sparkle is gone from the work art and the dark background keeps its colour (no grey wash). (Task 2/3 screenshots.)

---

### Task 1: Stage math for the Work frame

**Files:**
- Modify: `src/components/Scene/stage/stageMath.ts`
- Test: `src/components/Scene/stage/stageMath.test.ts`

**Interfaces:**
- Produces: `PHASE` with the new keys (`cardEnd 0.04, dissolveEnd 0.16, openEnd 0.32, aboutInEnd 0.38, aboutOutStart 0.50, aboutOutEnd 0.54, workStart 0.50, workEnd 0.62, rolesStart 0.62`); `SPACER_VH = 1000`; `StageWeights` gains `work: number` (0..1, eased over `workStart-workEnd`) and `about` becomes the in-then-out window (0 before 0.32, 1 at 0.38-0.50, 0 from 0.54); `export function roleWeights(p: number, n: number): number[]` (length `n`; see Global Constraints); `export interface ReducedStage { toCurtain: number; open: number; work: number; card: number; about: number; roleIndex: number }` and `export function reducedStage(p: number, n: number): ReducedStage` (discrete values per the reduced-motion rule; `roleIndex` is -1 before Work); `illustrationLayout(vpW, vpH, imgAspect, anchor: "left" | "right" = "right")` (anchor "left" puts the image's left edge at the viewport's left edge: `centerX = aspect * scale - vpW / 2`).
- Consumes: nothing new.

- [ ] **Step 1: Update and extend tests** in `stageMath.test.ts`:
  - Replace the old window expectations: `stageWeights(0)` = card 1 and zeros; `stageWeights(0.16)` toCurtain 1; `stageWeights(0.32)` open 1, about 0; `stageWeights(0.44)` = about 1, work 0; `stageWeights(0.54)` about 0 and work in (0,1); `stageWeights(0.62)` work 1; `stageWeights(1)` = card 0, toCurtain 1, open 1, work 1, about 0.
  - Monotonic: toCurtain/open/work non-decreasing and card non-increasing over p in 0..1 step 0.005; NaN -> same as 0; clamping unchanged. `SPACER_VH` is 1000.
  - `roleWeights(p, 5)`: all zero at p = 0.5; role 0 is 1 at 0.62 and 0.65; role i is 1 at the centre of its step (`0.62 + (i + 0.5) * 0.38 / 5`); role 4 is 1 at p = 1; for 400 sample p values in [0.5, 1] the sum is <= 1 + 1e-9 and at most one weight exceeds 0.5; length equals `n` for n = 1, 3, 5; `roleWeights(NaN, 5)` is all zeros; `n = 0` returns `[]`.
  - `reducedStage`: p = 0.1 -> landing (card 1, others 0, roleIndex -1); p = 0.3 -> About (toCurtain 1, open 1, about 1, work 0); p = 0.5 -> Work (work 1, about 0, card 0) with `roleIndex` 0; p = 0.99 and 1 -> `roleIndex` 4 (n = 5); `roleIndex` always within -1..n-1.
  - `illustrationLayout(1920, 1080, 16/9, "left")`: centerX ~ 0 (fills the viewport); `(2560, 1080, 16/9, "left")`: image left edge at the viewport's left (`centerX - scale * aspect` ~ -1280) and right edge inside the viewport; `(1920, 1200, 16/9, "left")` fits by width and is vertically centred; default anchor still equals "right".

- [ ] **Step 2: Run and confirm failures**
  Run: `npx vitest run src/components/Scene/stage/stageMath.test.ts`
  Expected: FAIL (new exports missing, windows changed).

- [ ] **Step 3: Implement** in `stageMath.ts`: new `PHASE`, `SPACER_VH`, `stageWeights` (about = in-window times (1 - out-window)), `roleWeights` (per step: fade-out over the first quarter of the step's lead edge, fade-in over the next quarter, so neighbours never overlap; the first role's fade-in window is `0.58-0.62`), `reducedStage`, `illustrationLayout` anchor.

- [ ] **Step 4: Run the whole suite**
  Run: `npx vitest run && npx tsc -p tsconfig.json --noEmit`
  Expected: PASS. (`useStageScroll.ts` still compiles because `StageWeights` only gained a field; if a type error appears, fix it minimally and note it in the ledger.)

- [ ] **Step 5: Commit**
  ```bash
  git add public/hero/work.jpg docs/superpowers src/components/Scene/stage/stageMath.ts src/components/Scene/stage/stageMath.test.ts
  git commit -m "stage: phase windows, role weights and reduced states for the Work frame"
  ```

---

### Task 2: Fourth home in the shader and scene

**Files:**
- Modify: `src/components/Scene/stage/stageShaders.ts`, `src/components/Scene/stage/StageScene.tsx`
- Test: `src/components/Scene/stage/stageShaders.test.ts`

**Interfaces:**
- Consumes: `illustrationLayout(..., "left")`, `reducedStage`, `stageWeights` (Task 1); `inpaintRect`, `samplePortrait` (existing).
- Produces: `StageProgress` becomes `{ toCurtain: number; open: number; work: number }`; `StageSceneProps` gains `workSrc: string`; shader attributes `aWork`, `aColorWork`; uniforms `uWork`, `uScale3` (same value as `uScale2`), `uCenter3` (left-anchored centre).
- Shader contract: at `uWork = 0` output is exactly the current behaviour; `uWork` moves each dot from its illustration home (`px2`, `aColorIllus`) to its work home (`px3 = aWork.xy * uScale3 + uCenter3`, `aColorWork`) with a per-seed stagger (`dw = clamp(uWork * 1.4 - aSeed * 0.4, 0.0, 1.0)`), a small swirl and the ember tint in flight (include `sin(dw * 3.14159)` in the existing `motion` term); at `uWork = 1` every dot sits exactly at its work home in its work colour; the landing eruption retirement (`t = mix(1.0, t, 1.0 - smoothstep(0.0, 0.05, uToCurtain))`) and `COVER_ASPECT` handling stay.

- [ ] **Step 1: Write failing shader tests** (append to `stageShaders.test.ts`): the vertex shader declares `aWork`, `aColorWork`, `uWork`, `uScale3`, `uCenter3`; contains `clamp(uWork * 1.4 - aSeed * 0.4, 0.0, 1.0)`; the existing smoothstep guard tests still pass over the new source.

- [ ] **Step 2: Run and confirm failure**
  Run: `npx vitest run src/components/Scene/stage/stageShaders.test.ts`
  Expected: new tests FAIL.

- [ ] **Step 3: Implement the shader changes** per the contract.

- [ ] **Step 4: Implement the scene changes** in `StageScene.tsx`: load `workSrc` with the other two images (same 8 s timeout, any failure falls back); sample it with `inpaintRect(raw, SPARKLE_RECT, SPARKLE_SOURCE_DX)` first and **no** `liftFloor`; upload `aWork` / `aColorWork`; layout sets `uScale3 = uScale2` and `uCenter3` from `illustrationLayout(w, h, workAspect, "left")` (the work image's own aspect); `uWork` is copied from `progressRef.current.work` (or the `?stage=` override via `stageWeights`); the reduced-motion state key and snapping include `work`; the mount effect depends on `workSrc` too.

- [ ] **Step 5: Run unit tests and type check**
  Run: `npx vitest run && npx tsc -p tsconfig.json --noEmit`
  Expected: shader tests PASS; tsc fails only where `HomePage.tsx` / `useStageScroll.ts` do not yet pass `workSrc` / `work` (fixed in Task 3), so commit after Task 3 if tsc is red (ledger it).

- [ ] **Step 6: Commit**
  ```bash
  git add src/components/Scene/stage
  git commit -m "stage: fourth home per dot (work illustration), uWork morph"
  ```

---

### Task 3: Roles panel, scroll hook, page, docs, browser verification

**Files:**
- Modify: `src/hooks/useStageScroll.ts`, `src/pages/HomePage.tsx`, `src/pages/HomePage.module.scss`, `readme_dev.md`

**Interfaces:**
- Consumes: `stageWeights`, `roleWeights`, `reducedStage`, `SPACER_VH` (Task 1); `StageScene` with `workSrc`, `StageProgress.work` (Task 2); `info.work_experience` items (`company_name`, `position`, `start_date`, `end_date`, `location`, `client`, `responsibilities`).
- Produces: `useStageScroll(containerRef, progressRef, roleCount: number)`: also writes `progressRef.current.work`; sets CSS variables `--stage-work` and `--stage-role-<i>` (0..1) for `i` in `0..roleCount-1`; sets `data-work-on="true|false"` (true while any role weight > 0.05); under reduced motion uses `reducedStage` (card/about/roles snapped; a role index sets that role's weight to 1 and the rest to 0).

- [ ] **Step 1: Update `useStageScroll.ts`** per the contract (keep `?stage=` freeze, reduced snap, damping, listeners, reset-to-top).

- [ ] **Step 2: Update `HomePage.tsx`** (`StageHome`): pass `workSrc="/hero/work.jpg"`; read `info.work_experience`; render a fixed right-side `<section aria-label="Work experience">` containing one `<article>` per role (all stacked in the same place, opacity from `var(--stage-role-<i>)`, set through an inline `style={{ opacity: "var(--stage-role-" + i + ", 0)" }}` or a CSS class per index) with the fields in the Global Constraints and the `i / n` counter; the section is `visibility: hidden` when `data-work-on="false"`. The About panel and name card behave as before.

- [ ] **Step 3: Style** in `HomePage.module.scss` (inside the existing stage rules): panel position/typography per Global Constraints; reduced-motion opacity transition and delayed `visibility` like the other overlays.

- [ ] **Step 4: Run tests, type check, build**
  Run: `npx vitest run && npx tsc -p tsconfig.json --noEmit && npx vite build`
  Expected: PASS / no errors.

- [ ] **Step 5: Readme** in `readme_dev.md` "Scroll stage" section: new phase table, how to add a frame (new home + panel + windows), replacing `work.jpg` (and the sparkle rect), the role fade rule, memory note, reduced-motion states.

- [ ] **Step 6: Browser verification** (SwiftShader flags; own dev server). Expected throughout: one `<canvas>`, no unexpected console errors, no horizontal scroll, no nav.
  - Screenshots at `?stage=` 0.44 (About), 0.52 (mid-morph), 0.60, 0.70, 0.85, 1.0 at 1920x1080; 0.44 and 1.0 at 2560x1440; 1.0 at 1920x1200 and 2560x1080. Read each: the work art sits on the left in dots (dark background kept, lamp/monitor/figure recognisable, no sparkle), the right panel shows exactly one role, text readable, counter correct, panel clear of the monitor.
  - A role boundary screenshot (the p between two roles, e.g. `0.62 + 0.38/5`): neither role fully readable, never two at once.
  - Real scroll: from the top to the bottom and back; About -> Work -> About reversible; reload scrolled to 0.8 first paints with a settled state.
  - Reduced motion: states at 0.1 / 0.3 / 0.5 / 0.99 match the rule, panels hidden/visible correctly.
  - Missing `work.jpg` (route abort) -> gradient site with content, no blank screen.
  - Resize: 4 resizes create 0 GPU buffers (adapt `resize.cjs`).
  - Tab focus at p = 0.7: no invisible links focusable (name card and About hidden); at p = 0: only the 4 hero links and the sound controls.
  - `?render=gradient` and a 1280 px window unchanged; `/` -> `/projects` -> `/` leaves one canvas and scroll 0.

- [ ] **Step 7: Commit and push**
  ```bash
  git add -A src readme_dev.md
  git commit -m "stage: Work frame - work illustration on the left, roles step through on the right"
  git push origin webgl-rework
  ```
  Expected: push succeeds.
