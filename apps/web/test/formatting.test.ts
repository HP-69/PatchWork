import { EditorState, type StateCommand } from "@codemirror/state";
import { describe, expect, test } from "vitest";
import { toggleInline } from "../lib/formatting";

/** Run a command on text whose selection is written as `[` … `]`. */
function run(command: StateCommand, marked: string): string {
  const anchor = marked.indexOf("[");
  const head = marked.indexOf("]") - 1;
  let state = EditorState.create({
    doc: marked.replace("[", "").replace("]", ""),
    selection: { anchor, head },
  });
  command({ state, dispatch: (tr) => void (state = tr.state) });
  const { from, to } = state.selection.main;
  const text = state.doc.toString();
  return `${text.slice(0, from)}[${text.slice(from, to)}]${text.slice(to)}`;
}

describe("inline marks", () => {
  test.each([
    ["a [word] b", "a **[word]** b"],
    ["a **[word]** b", "a [word] b"],
    ["a [**word**] b", "a [word] b"],
    ["a *[word]* b", "a ***[word]*** b"],
    ["a ***[word]*** b", "a *[word]* b"],
    ["[]", "**[]**"],
  ])("bold: %s", (before, after) => expect(run(toggleInline("**"), before)).toBe(after));

  test("italic does not mistake bold for its own mark", () => {
    expect(run(toggleInline("*"), "**[word]**")).toBe("***[word]***");
  });
});
