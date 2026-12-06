import { expect, test } from "vitest";
import { outline } from "../lib/outline";

test("lists headings with their lines, skipping code blocks", () => {
  const text = "# **One** #\n```sh\n# comment\n```\ntext\n### See [docs](http://x)\n#nospace\n~~~\n# no\n```\n";
  expect(outline(text)).toEqual([
    { level: 1, title: "One", line: 1 },
    { level: 3, title: "See docs", line: 6 },
  ]);
});
