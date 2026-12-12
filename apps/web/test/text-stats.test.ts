import { expect, test } from "vitest";
import { textStats } from "../lib/text-stats";

test("counts words, characters and reading time", () => {
  expect(textStats("")).toEqual({ words: 0, characters: 0, minutes: 0 });
  expect(textStats("# Don't panic!")).toEqual({ words: 2, characters: 14, minutes: 1 });
  expect(textStats("😀").characters).toBe(1);
  expect(textStats("word ".repeat(441)).minutes).toBe(3);
});
