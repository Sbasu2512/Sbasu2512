import { describe, it, expect } from "vitest";
import { PORTRAIT_VERT, PORTRAIT_FRAG } from "./portraitShaders";

// GLSL leaves smoothstep(edge0, edge1, x) undefined when edge0 >= edge1; some GPUs return garbage.
describe("portrait shaders", () => {
  for (const [name, src] of [["vertex", PORTRAIT_VERT], ["fragment", PORTRAIT_FRAG]] as const) {
    it(`${name} shader only uses smoothstep with edge0 < edge1`, () => {
      const calls = [...src.matchAll(/smoothstep\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,/g)];
      for (const [call, e0, e1] of calls) {
        expect(Number(e0), call).toBeLessThan(Number(e1));
      }
    });
  }

  it("uses smoothstep at all (guards the regex above against silently matching nothing)", () => {
    expect([...PORTRAIT_VERT.matchAll(/smoothstep\(/g)].length).toBeGreaterThan(0);
    expect([...PORTRAIT_FRAG.matchAll(/smoothstep\(/g)].length).toBeGreaterThan(0);
  });
});
