# Landing page: spinning SB loader + dot-portrait hero

Branch: `webgl-rework`. Status: approved by Shaan in conversation (2026-12-16).

## Intent and why
Give the WebGL version of the site a first impression that feels personal and
cinematic, in the spirit of two reference reels Shaan shared: a scroll-driven
"Pear" agency site (painterly imagery, halftone/pixel dissolves between scenes)
and a particle-portrait portfolio (points erupt from a hot-spot and assemble
into a figure). The landing page is the first slice of a larger WebGL rework.

## What the visitor sees
1. **Loader (~2 s).** The SB badge logo spins on a dark background (eased
   spin-up and spin-down) with a thin ring tracing progress. It cross-fades
   into the hero. Replaces today's starfield + staged text + progress bar.
2. **Hero.** Shaan's illustrated portrait (blue polo, glasses, orange/yellow
   watercolour splash) rendered as fine dots in **true colour**: each dot takes
   its colour from the pixel it samples. Dots erupt upward from the chest and
   settle into the portrait. The white background is dropped, so only the
   person and the splash are drawn, on a near-black background. Afterwards the
   dots shimmer slightly and drift away from the mouse pointer.
3. **Dialog.** The existing glass card, moved **below** the portrait: name,
   typewriter line, and the mail, LinkedIn, GitHub and resume icons. Content
   and links unchanged (all from `info.json`).

## Goals
- Spinning-logo loader, dot-portrait hero, card below it, as above.
- Works inside the existing render-mode system: dots only in the WebGL mode
  (1920 px wide and up, hardware WebGL); everything else keeps today's
  gradient landing.
- Smooth on a mid-range GPU; no blank page if WebGL fails.

## Non-goals (this slice)
- No "Reveal" / photo mode and no dots-to-photo wipe. Dots only.
- No page-to-page transitions yet. **Next slice:** a Pear-style effect
  (scroll-driven cross-dissolve with halftone / pixel breakup) between pages.
  The hero's point-cloud code should be reusable for that, but nothing is built
  for it now.
- Other pages' scenes (forest, city, harbor, etc.) are untouched.

## Anti-goals (failure even if it "works")
- A blurry logo.
- A hero that tanks frame rate or heats the laptop.
- Dots that read as noise instead of recognisably Shaan.
- A broken or blank landing when WebGL is missing, lost, or reduced-motion is on.

## Constraints
- Stack: Vite, React 18, TypeScript, SCSS modules, three@0.160. No new
  dependencies unless clearly needed.
- Follow the existing guard pattern (`useRenderMode`, `fallBackToGradient`,
  context-loss handling, DPR cap ~1.5, ResizeObserver, cleanup/dispose).
- `prefers-reduced-motion`: static dot portrait, no eruption/shimmer, shorter or
  static loader.
- Copy stays in `src/data/info.json` / existing data flow.
- The portrait lives in `public/` (copied from Shaan's upload).

## Approaches considered
- **A. Sampled points with a GPU-animated shader (chosen).** At load, sample
  the portrait on a canvas into a point buffer (position, colour, per-point
  random); a vertex shader animates eruption, shimmer and pointer repel from
  uniforms. Cheap, deterministic, reusable for the later transition.
- **B. Full GPU particle simulation (FBO ping-pong).** More physical motion,
  but heavy, more fragile across GPUs, and overkill for one portrait.
- **C. Fragment-shader halftone of the image.** Cheapest, but it is not real
  particles, so no eruption and no drift. Rejected: misses the point.

## Decisions made with Shaan
- True-colour dots (not single-colour ember).
- Dots only; no reveal.
- Loader is the SB logo spinning; hero is the portrait as dots; card below.
- WebGL mode only; gradient fallback stays.

## Calls I made (not yet confirmed by Shaan)
- The current logo file is 40x40, too small to spin at full size. Loader reads
  a high-resolution `public/logo-sb.(svg|png)` if Shaan supplies one; until then
  a vector placeholder monogram is used, clearly marked and trivially swapped.
- Background-drop by keying near-white, low-saturation pixels, with density
  weighted toward edges and saturated areas so glasses, hair and shirt read.
- Point count is adaptive to viewport and GPU tier (roughly 120k-250k).
- The loader keeps the existing ambient-audio hook as is.
- Pointer interaction is subtle repel with ease-back; no click behaviour.

## Left to the builder
Exact counts, easing curves, eruption noise, card spacing at 1920x1080 and
larger, and the loader duration (target ~2 s, never gating on slow image load
beyond a sensible timeout).
