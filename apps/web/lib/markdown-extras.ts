import type { Extension } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { toggleBlock, toggleInline } from "./formatting";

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
];
