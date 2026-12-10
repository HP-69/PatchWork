import { expect, test } from "vitest";
import { filterCommands } from "../lib/filter-commands";

test("matches every word in any order, best matches first", () => {
  const items = ["Export page", "Page setup", "Undo"].map((label) => ({ label }));
  const search = (query: string) => filterCommands(items, query).map((i) => i.label);
  expect(search("page")).toEqual(["Page setup", "Export page"]);
  expect(search("PAGE exp")).toEqual(["Export page"]);
  expect(search(" ")).toHaveLength(3);
  expect(search("zzz")).toEqual([]);
});
