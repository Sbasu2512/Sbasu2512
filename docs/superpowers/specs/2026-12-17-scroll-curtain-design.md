# Scroll-driven stage: portrait dissolves into the curtain, curtain opens on "Who Am I"

Branch: `webgl-rework`. Status: approved by Shaan in conversation (2026-12-17). Builds on
`2026-12-16-landing-dots-design.md` (landing: SB loader + dot portrait + name card).

## Intent and why
The WebGL version of the site should feel like one continuous, cinematic screen rather than a set of
pages with a nav bar. Reference: the "Pear" reel (scroll-driven, painterly scenes that dissolve into
each other through pixel/halftone breakup) and the dot-morph from the sl.devspace reel. Shaan's words:
"User scrolls, only the frames change, the screen stays intact. On scroll (down), the dots dissolve and
the scene becomes a man removing the curtain covering the whole screen, which will show the Who Am I
part." This slice builds the first transition (Landing -> Who Am I). Work, Education, Projects and Skills
become further frames later, one slice each.

## What the visitor sees (WebGL mode only, `/`)
Scrolling is native (a tall invisible spacer); one fixed screen never navigates. Scroll position `p` in
[0, 1] drives everything, smoothed so it feels weighted, and fully reversible (scroll up = play backwards).

1. **p 0.00-0.10 Landing.** Exactly today's landing: dot portrait settled, name card below it.
2. **p 0.10-0.40 Dissolve.** The name card fades out. The portrait's dots break up and flow into a **navy
   curtain of dots with vertical folds that covers the whole screen** (a dot-to-dot morph, with the ember
   in-flight tint used by the eruption).
3. **p 0.40-0.80 Curtain opens.** The curtain draws sideways to the right and gathers at the right edge
   while the dots of the illustration (man, splash, floor) resolve in the middle: the man "pulls it".
   The scroll position is the hand on the curtain (scrubbed, not a one-shot animation).
4. **p 0.80-1.00 Who Am I.** End state is the supplied illustration in true-colour dots on near-black,
   with a "Who Am I" heading and the About copy on the left, over the empty half of the painting.
5. **No nav** in this mode. The sound toggle stays.

Gradient mode (below 1920 px, no hardware WebGL, `?render=gradient`) is unchanged: the old landing,
About page and nav bar.

## Goals
- One persistent canvas for the whole stage; no teardown or second WebGL context while scrolling.
- Landing -> Who Am I as described, reversible, smooth on a mid-range GPU.
- Reuse the existing sampler, point budget, dot sizing and guard pattern (`fallBackToGradient`).
- Honour `prefers-reduced-motion` (no scrubbed morph; frames switch with a short crossfade).
- Leave a clear seam for the next frames (a frame list, not hard-coded two-frame logic where cheap).

## Non-goals (this slice)
- Work, Education, Projects, Skills frames (later slices). The routes keep working by URL.
- Touch/keyboard scroll tuning beyond what native scrolling gives. No snap-scrolling, no wheel hijack.
- Mobile / gradient-mode changes. Audio changes. New copy: the About text comes from `info.json`.

## Anti-goals
- A hard cut or flash between frames. A second full-screen canvas appearing mid-scroll.
- Hijacking the scrollbar/wheel so the page feels broken or unscrollable.
- Dark curtain dots vanishing into the near-black background.

## Constraints
- Stack as before: Vite, React 18 (StrictMode), TS, SCSS modules, three@0.160, vitest for pure modules.
- Point budget unchanged: `clamp(round(w*h*min(dpr,1.5)*0.06), 120000, 250000)`; three attribute sets
  (portrait, curtain, illustration) share that one count, so GPU memory is ~3x the landing's attributes.
- Assets: `public/hero/portrait.jpg` (exists), `public/hero/curtain.jpg` (new, 1344x756, from Shaan's
  generated illustration). The illustration has a small Gemini sparkle mark over the curtain near its
  bottom-right (about x 1205-1250, y 612-658 of 1344x756, i.e. fractions x 0.897-0.930, y 0.81-0.87):
  it must not become dots. The faint pale watermark texture on the white is already keyed out (measured
  min channel >= 246 on the left half).
- Commits carry the two attribution lines from the session reminder.

## Approaches considered
1. **One canvas, three attribute sets in one `Points` draw, shader-morph by uniform progress (chosen).**
   Each dot has a portrait position, a curtain position and an illustration position (+ colours); the
   vertex shader mixes them from `uProgress`. Cheapest (one draw call), exactly reversible, matches the
   dot-morph look. Cost: 3x attribute memory; dot-to-dot pairing is random, so motion reads as a
   "dissolve" rather than a guided morph (that is what we want).
2. **Snapshot each frame to a texture and dissolve in a fragment shader.** Closest to Pear's pixel
   breakup but loses the dots-only identity and the dot-level motion. Rejected.
3. **Separate canvas per frame with a CSS dot-mask wipe.** Two WebGL contexts overlap and the landing
   review found context-release problems; also not scrubbed. Rejected.

## Decisions (Shaan's)
- Nav removed in WebGL mode; scroll drives frames; screen stays intact.
- Curtain covers the whole screen first, then is pulled aside by the man (scrubbed by scroll).
- Illustration: `curtain.jpg` (man in dhoti/angavastram pulling a navy curtain, orange/yellow splash).
- Landing -> Who Am I only, in this slice.

## My calls (not yet confirmed by Shaan; flagged in the final report)
- Phase windows above (0.10/0.40/0.80) and total scroll length of about 400 vh. Tunable constants.
- **Interim reachability:** while Work/Education/Projects/Skills have no frames, WebGL mode shows no way
  to reach them (they still work by URL and in gradient mode). The resume icon on the landing keeps working.
- Illustration is fitted fully visible ("contain"), anchored right, vertically centred, so the man is
  never cropped; wider screens just get more empty dark space on the left.
- Dark curtain/clothing dots get a brightness lift so they read on near-black (floor of about 0.22 relative
  luminance on foreground pixels of the illustration), applied at sampling time.
- Curtain-cover cloud is procedural: vertical drapery folds (sine bands with slow variation), navy palette
  taken from the illustration's curtain.
- Scroll smoothing: critically damped follow of the native scroll position (about 0.12 s response).
- Reduced motion: no scrub; frames crossfade at p = 0.5 using the settled portrait and settled illustration.
- Hero card and About copy are DOM overlays (selectable, accessible), faded by CSS variables set from the
  same smoothed progress; About text is the full `about_me` paragraphs with a "Who Am I" heading.
- Debug: `?stage=<0..1>` freezes progress at that value so screenshots and tests are deterministic.

## Left to the builder
Exact shader easing and per-dot stagger, fold frequencies and palette of the curtain cloud, overlay type
sizes (About copy is long: fit it in the left half at 1920x1080 and 2560x1440 without scrolling inside it),
and how the scroll spacer is mounted so `/` still works as a normal route in gradient mode.
