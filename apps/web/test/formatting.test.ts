import { EditorState, type StateCommand } from "@codemirror/state";
import { describe, expect, test } from "vitest";
import { insertLink, insertSnippet, SNIPPETS, toggleBlock, toggleInline } from "../lib/formatting";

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

describe("blocks", () => {
  test.each([
    ["h1", "Ti[]tle", "# Ti[]tle"],
    ["h1", "# Ti[]tle", "Ti[]tle"],
    ["h2", "# Ti[]tle", "## Ti[]tle"],
    ["bullet", "[]", "- []"],
    ["task", "- [one\n- two]", "- [ ] [one\n- [ ] two]"],
    ["number", "[one\n\ntwo]", "1. [one\n\n2. two]"],
    ["quote", "  in[]dented", "  > in[]dented"],
  ] as const)("%s: %j", (block, before, after) => {
    // Task markers contain brackets too, so compare without the selection marks for those.
    const plain = (text: string) => (block === "task" ? text.replace(/\[(?! \])|(?<!\[ )\]/g, "") : text);
    expect(plain(run(toggleBlock(block), before))).toBe(plain(after));
  });
});

describe("insertions", () => {
  const insert = (command: StateCommand, doc: string, anchor: number, head = anchor) => {
    let state = EditorState.create({ doc, selection: { anchor, head } });
    command({ state, dispatch: (tr) => void (state = tr.state) });
    const { from, to } = state.selection.main;
    return { text: state.doc.toString(), selected: state.sliceDoc(from, to), from };
  };

  test("a link selects its address", () => {
    expect(insert(insertLink, "see docs", 4, 8)).toMatchObject({
      text: "see [docs](https://)",
      selected: "https://",
    });
  });

  test("snippets start on their own line and place the cursor", () => {
    expect(insert(insertSnippet(SNIPPETS.code), "text", 4)).toMatchObject({
      text: "text\n\n```\n\n```\n",
      from: 10,
    });
    expect(insert(insertSnippet(SNIPPETS.table), "", 0).text).toMatch(/^\| Column \| Column \|\n/);
  });
});
