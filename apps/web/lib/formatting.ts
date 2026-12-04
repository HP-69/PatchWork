import { EditorSelection, type StateCommand } from "@codemirror/state";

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
