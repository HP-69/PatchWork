import { expect, test } from "vitest";
import { fileName, languageOf } from "../lib/export";

test("file names are safe and carry the right extension", () => {
  expect(fileName("Q3: Plan / Draft!", "Markdown")).toBe("q3-plan-draft.md");
  expect(fileName("Čaj", "Python")).toBe("čaj.py");
  expect(fileName("../..", "Shell")).toBe("untitled.sh");
});

test("languages are recognised from file names", () => {
  expect(languageOf("a.b.RS")).toBe("Rust");
  expect(languageOf("config.yaml")).toBe("YAML");
  expect(languageOf("notes")).toBe("Markdown");
});
