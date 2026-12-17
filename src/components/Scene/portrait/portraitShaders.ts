/**
 * Dot-portrait shaders. Portrait units: the image height spans y in [-1, 1], x in [-aspect, aspect].
 * The camera is orthographic in CSS pixels, so `uScale` (px per portrait unit) and `uCenter`
 * (px offset of the portrait's centre from the viewport centre, y up) place and size the portrait.
 */
export const PORTRAIT_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSeed;

uniform float uTime;
uniform float uScale;
uniform float uDpr;
uniform float uSizeScale;
uniform vec2 uCenter;
uniform vec2 uMouse;

varying vec3 vColor;
varying float vAlpha;

const vec2 ORIGIN = vec2(0.0, -0.5);   // the eruption starts at the chest
const float DURATION = 2.2;            // seconds for one dot to travel to its place
const float MAX_DELAY = 0.9;           // seconds of per-dot stagger

void main() {
  vec2 target = position.xy;
  float t = clamp((uTime - aSeed * MAX_DELAY) / DURATION, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - t, 3.0);   // easeOutCubic

  // A small cloud around the origin, then a swirling flight to the target.
  float a = aSeed * 43.9822;
  vec2 start = ORIGIN + vec2(cos(a), sin(a)) * (0.04 + 0.12 * fract(aSeed * 13.7));
  vec2 swirl = vec2(sin(aSeed * 40.0 + uTime * 1.6), cos(aSeed * 31.0 + uTime * 1.3)) * 0.22 * (1.0 - e) * sin(t * 3.14159);
  vec2 p = mix(start, target, e) + swirl;

  // Once home: a faint shimmer, and a soft push away from the pointer.
  float settled = smoothstep(0.85, 1.0, t);
  p += vec2(sin(uTime * 1.3 + aSeed * 50.0), cos(uTime * 1.1 + aSeed * 37.0)) * 0.004 * settled;
  vec2 d = p - uMouse;
  float k = 1.0 - smoothstep(0.0, 0.18, length(d));
  p += normalize(d + vec2(1e-5)) * k * k * 0.06 * settled;

  gl_Position = projectionMatrix * vec4(p * uScale + uCenter, 0.0, 1.0);
  gl_PointSize = 1.9 * uDpr * uSizeScale * (0.8 + 0.6 * aSeed) * (1.0 + (1.0 - e) * 1.2);

  // Hot ember while in flight, true colour on arrival.
  vColor = mix(vec3(1.0, 0.55, 0.15), aColor, smoothstep(0.1, 0.8, e));
  vAlpha = smoothstep(0.0, 0.12, t);
}
`;

export const PORTRAIT_FRAG = /* glsl */ `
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
