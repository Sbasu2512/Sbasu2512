import { COVER_ASPECT } from "./curtainCover";

/**
 * Stage shaders. Every dot has three homes: its portrait position (image units, `position`), its place in
 * the curtain that covers the screen (`aCover`, stage units: viewport height spans [-1, 1]) and its place in
 * the illustration (`aIllus`, image units). Each space is mapped to CSS px relative to the viewport centre by
 * its own scale/centre uniforms; the orthographic camera is in CSS px.
 *
 *   uToCurtain 0 -> 1 : portrait dissolves into the curtain
 *   uOpen      0 -> 1 : the curtain is drawn to the right and the dots settle into the illustration
 * At (0, 0) the output is the landing portrait; at (1, 1) every dot sits at its illustration position.
 */
export const STAGE_VERT = /* glsl */ `
attribute vec3 aCover;
attribute vec3 aIllus;
attribute vec3 aColor0;
attribute vec3 aColorCover;
attribute vec3 aColorIllus;
attribute float aSeed;

uniform float uTime;
uniform float uToCurtain;
uniform float uOpen;
uniform float uDpr;
uniform float uSize0;
uniform float uSize2;
uniform vec2 uMouse;
uniform float uScale0;
uniform vec2 uCenter0;
uniform float uScaleStage;
uniform float uScale2;
uniform vec2 uCenter2;
uniform float uHalfW;

varying vec3 vColor;
varying float vAlpha;

const vec2 ORIGIN = vec2(0.0, -0.5);   // the eruption starts at the chest
const float DURATION = 2.2;            // seconds for one dot to travel to its place
const float MAX_DELAY = 0.9;           // seconds of per-dot stagger
const vec3 EMBER = vec3(1.0, 0.55, 0.15);
const float COVER_ASPECT = ${COVER_ASPECT.toFixed(4)};   // aspect the cover cloud was generated at

void main() {
  // ---- Landing: eruption, shimmer, pointer repel (portrait units) ----
  vec2 target = position.xy;
  float t = clamp((uTime - aSeed * MAX_DELAY) / DURATION, 0.0, 1.0);
  // The eruption belongs to the landing only: once the dissolve starts it is over, however recently the page loaded.
  t = mix(1.0, t, 1.0 - smoothstep(0.0, 0.05, uToCurtain));
  float e = 1.0 - pow(1.0 - t, 3.0);   // easeOutCubic

  float a = aSeed * 43.9822;
  vec2 start = ORIGIN + vec2(cos(a), sin(a)) * (0.04 + 0.12 * fract(aSeed * 13.7));
  vec2 swirl0 = vec2(sin(aSeed * 40.0 + uTime * 1.6), cos(aSeed * 31.0 + uTime * 1.3)) * 0.22 * (1.0 - e) * sin(t * 3.14159);
  vec2 p = mix(start, target, e) + swirl0;

  float settled = smoothstep(0.85, 1.0, t);
  p += vec2(sin(uTime * 1.3 + aSeed * 50.0), cos(uTime * 1.1 + aSeed * 37.0)) * 0.004 * settled;
  vec2 d0 = p - uMouse;
  float k = 1.0 - smoothstep(0.0, 0.18, length(d0));
  float calm = 1.0 - smoothstep(0.0, 0.2, uToCurtain);   // no pointer push once the dissolve is under way
  p += normalize(d0 + vec2(1e-5)) * k * k * 0.06 * settled * calm;

  vec2 px0 = p * uScale0 + uCenter0;

  // ---- Dissolve: portrait -> curtain (per-dot stagger, swirl, ember tint in flight) ----
  float dd = clamp(uToCurtain * 1.4 - aSeed * 0.4, 0.0, 1.0);
  float eD = smoothstep(0.0, 1.0, dd);
  float cx = aCover.x / COVER_ASPECT;                                   // -1..1 across the screen, any aspect
  vec2 pxC = vec2(cx * uHalfW, aCover.y * uScaleStage);
  vec2 swirlD = vec2(sin(aSeed * 37.0 + dd * 6.0), cos(aSeed * 29.0 + dd * 5.0)) * 0.18 * uScaleStage * sin(dd * 3.14159);
  vec2 pos = mix(px0, pxC, eD) + swirlD;
  vec3 col = mix(aColor0, aColorCover, eD);

  // ---- Open: curtain gathers to the right edge (folds ripple), then dots settle into the illustration ----
  float u = clamp((cx + 1.0) * 0.5, 0.0, 1.0);                          // 0 left .. 1 right, keeps fold order
  float oo = clamp(uOpen * 1.4 - aSeed * 0.4, 0.0, 1.0);
  float sq = smoothstep(0.0, 0.6, oo);                                  // gathering
  float eI = smoothstep(0.35, 1.0, oo);                                 // settling into the illustration
  float gatherX = uHalfW * (0.74 + 0.26 * u);
  vec2 gathered = vec2(mix(pxC.x, gatherX, sq), pxC.y + sin(u * 38.0 + aSeed * 6.0) * 0.03 * uScaleStage * sq * (1.0 - eI));
  vec2 px2 = aIllus.xy * uScale2 + uCenter2;
  vec2 swirlO = vec2(sin(aSeed * 23.0 + oo * 5.0), cos(aSeed * 19.0 + oo * 4.0)) * 0.12 * uScaleStage * sin(oo * 3.14159);
  vec2 outPos = mix(gathered, px2, eI) + swirlO;
  // Until the curtain starts opening, the dissolve position stands; blend by uOpen reaching the dot.
  float openMix = smoothstep(0.0, 0.02, oo);
  pos = mix(pos, outPos, openMix);
  col = mix(col, aColorIllus, eI);

  float motion = max(sin(dd * 3.14159), sin(oo * 3.14159));
  col = mix(col, EMBER, motion * 0.55);

  // Hot ember while erupting, true colour on arrival.
  col = mix(EMBER, col, smoothstep(0.1, 0.8, e));

  gl_Position = projectionMatrix * vec4(pos, 0.0, 1.0);
  float sizeScale = mix(uSize0, uSize2, max(eD, eI));
  gl_PointSize = 1.9 * uDpr * sizeScale * (0.8 + 0.6 * aSeed) * (1.0 + (1.0 - e) * 1.2 + motion * 0.6);

  vColor = col;
  vAlpha = smoothstep(0.0, 0.12, t);
}
`;

export const STAGE_FRAG = /* glsl */ `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  float a = (1.0 - smoothstep(0.15, 0.5, d)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}
`;
