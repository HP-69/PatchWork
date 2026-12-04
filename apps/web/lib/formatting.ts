import { EditorSelection, type ChangeSpec, type StateCommand } from "@codemirror/state";

/** Wrap each selection in `mark`, or unwrap it if it already is. */
export const toggleInline =
  (mark: string): StateCommand =>
  ({ state, dispatch }) => {
    const size = mark.length;
    const change = state.changeByRange((range) => {
      const { from, to } = range;
      const text = state.sliceDoc(from, to);
      if (text.length >= size * 2 && text.startsWith(mark) && text.endsWith(mark)) {
        return {
          changes: [
            { from, to: from + size },
            { from: to - size, to },
          ],
          range: EditorSelection.range(from, to - size * 2),
        };
      }
      if (isMark(state.sliceDoc(0, from), mark, "end") && isMark(state.sliceDoc(to), mark, "start")) {
        return {
          changes: [
            { from: from - size, to: from },
            { from: to, to: to + size },
          ],
          range: EditorSelection.range(from - size, to - size),
        };
      }
      return {
        changes: [
          { from, insert: mark },
          { from: to, insert: mark },
        ],
        range: EditorSelection.range(from + size, to + size),
      };
    });
    dispatch(state.update(change, { scrollIntoView: true, userEvent: "input" }));
    return true;
  };

/** Whether `text` has exactly this mark at one end, so that `**` does not count as `*`. */
function isMark(text: string, mark: string, side: "start" | "end"): boolean {
  const run = (side === "end" ? /([*_~`])\1*$/ : /^([*_~`])\1*/).exec(text)?.[0] ?? "";
  if (run[0] !== mark[0]) return false;
  // "***" is bold and italic together, so it contains both marks.
  return run.length === mark.length || (mark[0] === "*" && run.length === 3);
}

const PREFIX = /^(\s*)(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/;

export type Block = "h1" | "h2" | "h3" | "quote" | "bullet" | "number" | "task";

const BLOCKS: Record<Block, { is: RegExp; prefix: (index: number) => string }> = {
  h1: { is: /^# $/, prefix: () => "# " },
  h2: { is: /^## $/, prefix: () => "## " },
  h3: { is: /^### $/, prefix: () => "### " },
  quote: { is: /^> $/, prefix: () => "> " },
  bullet: { is: /^[-*+] $/, prefix: () => "- " },
  number: { is: /^\d+[.)] $/, prefix: (index) => `${index + 1}. ` },
  task: { is: /^[-*+] \[[ xX]\] $/, prefix: () => "- [ ] " },
};

/** Turn the selected lines into this kind of block, or back into plain text if they all are. */
export const toggleBlock =
  (block: Block): StateCommand =>
  ({ state, dispatch }) => {
    const { from, to } = state.selection.main;
    const first = state.doc.lineAt(from).number;
    const last = state.doc.lineAt(to).number;
    const lines = [];
    for (let n = first; n <= last; n++) {
      const line = state.doc.line(n);
      // Blank lines between items stay blank, but a blank line on its own can start a block.
      if (line.text.trim() || first === last) lines.push(line);
    }
    const { is, prefix } = BLOCKS[block];
    const parsed = lines.map((line) => {
      const [, indent, old = ""] = PREFIX.exec(line.text)!;
      return { at: line.from + indent.length, old };
    });
    const remove = parsed.every(({ old }) => is.test(old));
    const changes: ChangeSpec[] = parsed.map(({ at, old }, i) => ({
      from: at,
      to: at + old.length,
      insert: remove ? "" : prefix(i),
    }));
    const tr = state.changes(changes);
    dispatch(
      state.update({
        changes: tr,
        // Keep the cursor after a prefix that was just inserted.
        selection: state.selection.map(tr, 1),
        scrollIntoView: true,
        userEvent: "input",
      }),
    );
    return true;
  };

/** Turn each selection into a link, and select the address so it can be typed over. */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const change = state.changeByRange(({ from, to }) => {
    const text = state.sliceDoc(from, to);
    const start = from + text.length + 3;
    return {
      changes: { from, to, insert: `[${text}](https://)` },
      range: text ? EditorSelection.range(start, start + 8) : EditorSelection.cursor(from + 1),
    };
  });
  dispatch(state.update(change, { scrollIntoView: true, userEvent: "input" }));
  return true;
};

/** Insert text on its own line. `|` marks where the cursor goes. */
export const insertSnippet =
  (snippet: string): StateCommand =>
  ({ state, dispatch }) => {
    const { from, to } = state.selection.main;
    const line = state.doc.lineAt(from);
    const lead = line.text.slice(0, from - line.from).trim() ? "\n\n" : "";
    const text = lead + snippet;
    const cursor = text.indexOf("|") < 0 ? text.length : text.indexOf("|");
    dispatch(
      state.update({
        changes: { from, to, insert: text.slice(0, cursor) + text.slice(cursor + 1) },
        selection: { anchor: from + cursor },
        scrollIntoView: true,
        userEvent: "input",
      }),
    );
    return true;
  };

export const SNIPPETS = {
  code: "```\n|\n```\n",
  // `|` is both the cursor mark and the table syntax, so the first cell loses its opening pipe
  // unless it is doubled.
  table: "|| Column | Column |\n| --- | --- |\n|  |  |\n",
  math: "$$\n|\n$$\n",
  divider: "---\n|",
  note: "> [!NOTE]\n> |",
};
