import { expect, test } from "vitest";
import { quilt } from "../lib/quilt";

test("a quilt is stable for its seed, and differs between seeds", () => {
  expect(quilt("a1", 3, 3)).toEqual(quilt("a1", 3, 3));
  expect(quilt("a1", 3, 3)).not.toEqual(quilt("a2", 3, 3));
  for (const { colors } of quilt("seed", 20, 5)) expect(colors[0]).not.toBe(colors[1]);
});
