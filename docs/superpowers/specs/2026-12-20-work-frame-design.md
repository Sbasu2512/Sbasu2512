# Work frame: the About illustration dissolves into Shaan at his desk; roles step through on the right

Branch: `webgl-rework`. Status: approved by Shaan in conversation (2026-12-19/20): "show it on the left side of
the screen, on the right side you keep the work experiences". Builds on `2026-12-17-scroll-curtain-design.md`.

## Intent and why
Continue the one-screen, scroll-driven WebGL site (the Pear-reel idea: frames change, the screen stays intact).
After "Who Am I", scrolling brings the **Work** frame: "something being worked on" is Shaan coding at a lamp-lit
desk (supplied artwork), with the work experience on the blank side. Recruiters should be able to read each role
without leaving the screen.

## What the visitor sees (WebGL mode only, `/`)
Same scroll model as before (native scroll over a tall spacer, smoothed, fully reversible). New phases appended
after "Who Am I" (fractions of total scroll; the spacer grows from 400 vh to 1000 vh):

| p | What happens |
|---|---|
| 0.00-0.04 | name card fades out (was 0-0.10) |
| 0.04-0.16 | portrait dissolves into the navy curtain |
| 0.16-0.32 | curtain drawn aside, About illustration resolves |
| 0.32-0.38 | "Who Am I" panel fades in; holds until 0.50 |
| 0.50-0.54 | "Who Am I" panel fades out |
| 0.50-0.62 | the About illustration's dots flow straight into the **work illustration** (dot-to-dot morph, ember tint in flight), art on the **left**, dark background painting included |
| 0.62-1.00 | the five roles step through on the **right**, newest first, one at a time (fade out, then fade in; never two readable at once) |

Each role shows: company, position, dates, location, "Client: X" when present, and the responsibilities paragraph,
plus a counter such as `1 / 5`. Gradient mode, the old Work page and nav are unchanged.

## Goals
- One canvas, no new WebGL context, no rebuild on resize; the morph is a fourth "home" per dot.
- Roles readable on the dark right half at 1920x1080, 2560x1440, 1920x1200, 2560x1080.
- Reversible scrolling; first paint matches scroll position; reduced motion without scrubbing.
- Next frames (Education, Projects, Skills) remain a pattern to repeat: new home + new panel + new windows.

## Non-goals
Education / Projects / Skills frames; links or click interactions inside the Work frame; changing About or the
landing's look; mobile / gradient mode; new copy (all text comes from `info.json` `work_experience`).

## Anti-goals
Two roles' text overlapping; dots washing the right half into noise that hurts legibility; the dark painting
turning grey; a flash or hard cut when the illustration changes.

## Constraints
- Same stack and guard pattern as the stage (`fallBackToGradient` on any failure, forceContextLoss on unmount).
- Asset: `public/hero/work.jpg` (1344x756, from Shaan's generated artwork, committed). A Gemini sparkle mark sits at
  about x 1200-1248, y 612-660 (fractions x 0.889-0.932, y 0.805-0.878): paint it over exactly as for the curtain
  image (`inpaintRect`, source 0.04 of the width to the right, which is plain dark background here).
- The artwork has **no white background to key out** (near-white pixels are 0.01 %), so every pixel is foreground:
  the sampler's weights (low for flat, unsaturated, edge-less areas) keep the background sparse and the figure,
  monitor, lamp and hands dense. **No dark-lift** for this image (the dark painting is the point); the About
  illustration keeps its lift.
- Memory: four homes x (position + colour) x 250k points is about 25 MB of vertex data; acceptable on the target
  (>= 1920 px, hardware WebGL); noted as a minor to slim later (vec2 positions).
- Commits carry the two attribution lines from the session reminder.

## Approaches considered
1. **Fourth home per dot, shader morph from the About illustration to the work illustration (chosen).** Same
   mechanism as the curtain, reversible, no extra draw call or canvas.
2. **Route through the curtain again** (About -> curtain -> work). Longer, repeats a beat already used, and the
   curtain's purpose (revealing About) is spent. Rejected.
3. **Crossfade two stacked canvases / images.** Loses the dots-only identity and needs a second context. Rejected.

## Decisions (Shaan's)
Artwork on the **left**, work experience on the **right**; scroll brings Work after "Who Am I" (Pear-style frame
change); the supplied artwork (`work.jpg`).

## My calls (not yet confirmed by Shaan; flagged in the final report)
- Phase windows in the table and the 1000 vh spacer (tunable constants).
- Roles in data order (newest first), one at a time with fade-out-then-fade-in; counter `n / 5`.
- Artwork fitted fully visible, **anchored left**, vertically centred (mirror of About's right anchor).
- Roles panel starts at 57 vw (the monitor ends at about 52 % of the image width), about 36 vw wide, light text
  with a soft shadow; sized from min(vw, vh) like the About panel.
- Dots morph with the same stagger/swirl/ember-in-flight style as the curtain.
- Reduced motion: no scrub. Discrete states: p < 0.25 landing, 0.25-0.5 About, >= 0.5 Work with the role chosen by
  five equal steps over 0.5-1.0; canvas dips between states (as before), panels fade.
- Hidden panels become `visibility: hidden` (not focusable, not announced) when faded out.

## Left to the builder
Exact easing/stagger constants for the work morph, role-crossfade widths, panel typography, and how the role
elements are generated from `info.work_experience` (count is data-driven, not hard-coded to 5).
