import { describe, it, expect } from "vitest";
import { STAGE_VERT, STAGE_FRAG } from "./stageShaders";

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
});
