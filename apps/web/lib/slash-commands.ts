import type { Completion, CompletionSource } from "@codemirror/autocomplete";
import type { StateCommand } from "@codemirror/state";
import { insertSnippet, SNIPPETS, toggleBlock } from "./formatting";

const COMMANDS: [name: string, detail: string, command: StateCommand][] = [
  ["/heading 1", "Large heading", toggleBlock("h1")],
  ["/heading 2", "Section heading", toggleBlock("h2")],
  ["/heading 3", "Small heading", toggleBlock("h3")],
  ["/bullets", "Bulleted list", toggleBlock("bullet")],
  ["/numbers", "Numbered list", toggleBlock("number")],
  ["/task", "Checklist item", toggleBlock("task")],
  ["/quote", "Quotation", toggleBlock("quote")],
  ["/note", "Highlighted note", insertSnippet(SNIPPETS.note)],
  ["/code", "Code block", insertSnippet(SNIPPETS.code)],
  ["/table", "Table", insertSnippet(SNIPPETS.table)],
  ["/math", "Math formula", insertSnippet(SNIPPETS.math)],
  ["/divider", "Horizontal line", insertSnippet(SNIPPETS.divider)],
];

const options: Completion[] = COMMANDS.map(([label, detail, command], i) => ({
  label,
  detail,
  boost: -i, // keep this order until something is typed
  apply(view, _completion, from, to) {
    view.dispatch({ changes: { from, to } });
    command(view);
  },
}));

/** Typing `/` at the start of a line lists things to insert. */
export const slashCommands: CompletionSource = (context) => {
  const line = context.state.doc.lineAt(context.pos);
  const match = /^\s*(\/[\w ]*)$/.exec(line.text.slice(0, context.pos - line.from));
  return match && { from: context.pos - match[1].length, options, validFor: /^\/[\w ]*$/ };
};
