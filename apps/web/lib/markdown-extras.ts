import { markdownLanguage } from "@codemirror/lang-markdown";
import type { Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { toggleBlock, toggleInline } from "./formatting";
import { emojiCompletion } from "./emoji";
import { slashCommands } from "./slash-commands";

/** Pasting a web address over selected text turns that text into a link. */
const pasteLink = EditorView.domEventHandlers({
  paste(event, view) {
    const url = event.clipboardData?.getData("text/plain").trim() ?? "";
    const { from, to } = view.state.selection.main;
    const text = view.state.sliceDoc(from, to);
    if (!/^https?:\/\/[^\s()]+$/.test(url) || !text || /[\n[\]]|^https?:/.test(text)) return false;
    const insert = `[${text}](${url})`;
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      userEvent: "input.paste",
    });
    event.preventDefault();
    return true;
  },
});

/** Editor behavior that only makes sense in Markdown documents. */
export const markdownExtras: Extension = [
  keymap.of([
    { key: "Mod-b", run: toggleInline("**"), preventDefault: true },
    { key: "Mod-i", run: toggleInline("*"), preventDefault: true },
    { key: "Mod-e", run: toggleInline("`"), preventDefault: true },
    { key: "Mod-Shift-x", run: toggleInline("~~"), preventDefault: true },
    { key: "Mod-Alt-1", run: toggleBlock("h1"), preventDefault: true },
    { key: "Mod-Alt-2", run: toggleBlock("h2"), preventDefault: true },
    { key: "Mod-Alt-3", run: toggleBlock("h3"), preventDefault: true },
  ]),
  pasteLink,
  markdownLanguage.data.of({ autocomplete: slashCommands }),
  markdownLanguage.data.of({ autocomplete: emojiCompletion }),
];
