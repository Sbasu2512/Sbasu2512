import { describe, it, expect } from "vitest";
import { STAGE_VERT, STAGE_FRAG } from "./stageShaders";
import { COVER_ASPECT } from "./curtainCover";

// GLSL leaves smoothstep(edge0, edge1, x) undefined when edge0 >= edge1; some GPUs return garbage.
describe("stage shaders", () => {
  for (const [name, src] of [["vertex", STAGE_VERT], ["fragment", STAGE_FRAG]] as const) {
    it(`${name} shader only uses smoothstep with edge0 < edge1`, () => {
      const calls = [...src.matchAll(/smoothstep\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,/g)];
      for (const [call, e0, e1] of calls) {
        expect(Number(e0), call).toBeLessThan(Number(e1));
      }
    });
  }

  it("uses smoothstep at all (guards the regex above against silently matching nothing)", () => {
    expect([...STAGE_VERT.matchAll(/smoothstep\(/g)].length).toBeGreaterThan(0);
    expect([...STAGE_FRAG.matchAll(/smoothstep\(/g)].length).toBeGreaterThan(0);
  });

  it("declares every attribute and uniform the scene feeds it", () => {
    for (const name of ["aCover", "aIllus", "aColor0", "aColorCover", "aColorIllus", "aSeed", "uTime", "uToCurtain", "uOpen", "uDpr", "uSize0", "uSize2", "uMouse", "uScale0", "uCenter0", "uScaleStage", "uScale2", "uCenter2", "uHalfW"]) {
      expect(STAGE_VERT, name).toContain(name);
    }
  });

  // The curtain cloud is generated once at COVER_ASPECT; the shader stretches it to whatever the viewport is, so a
  // resize never needs to rebuild (and re-upload) 250k points.
  it("stretches the cover cloud to the viewport from the same aspect it was generated at", () => {
    expect(STAGE_VERT).toContain(`const float COVER_ASPECT = ${COVER_ASPECT.toFixed(4)};`);
    expect(STAGE_VERT).toMatch(/aCover\.x\s*\/\s*COVER_ASPECT/);
  });

  // Fast scrolling right after load must not leave the landing's eruption (alpha, ember tint, size boost) running
  // inside the curtain and illustration states.
  it("retires the landing eruption as soon as the dissolve starts", () => {
    expect(STAGE_VERT).toMatch(/t\s*=\s*mix\(1\.0,\s*t,\s*1\.0\s*-\s*smoothstep\(0\.0,\s*0\.05,\s*uToCurtain\)\)/);
  });
});
