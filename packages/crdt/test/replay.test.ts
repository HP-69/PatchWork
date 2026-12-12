import * as fc from "fast-check";
import { expect, test } from "vitest";
import { Replay, TextDoc } from "../src";
import { simulate, steps } from "./helpers";

test("every step matches a document that applied the same operations", async () => {
  await fc.assert(
    fc.property(steps, (script) => {
      const { all } = simulate(script);
      const replay = new Replay(all);
      const doc = new TextDoc("x");
      expect(replay.textAt(0)).toBe("");
      for (const [i, op] of all.entries()) {
        doc.apply([op]);
        expect(replay.textAt(i + 1)).toBe(doc.toString());
      }
    }),
    { numRuns: 200 },
  );
});

test("jumping past a keyframe gives the right text", () => {
  const { ops } = new TextDoc("a").replace(0, 0, "x".repeat(1200) + "end");
  const replay = new Replay(ops);
  expect(replay.length).toBe(1203);
  for (const step of [499, 500, 501, 1000, 1201]) expect(replay.textAt(step)).toHaveLength(step);
  expect(replay.positionAt(700)).toBe(700);
});
