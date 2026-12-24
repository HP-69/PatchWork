import { autocompletion, closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import {
  Annotation,
  ChangeSet,
  Prec,
  StateEffect,
  StateField,
  type Extension,
  type Range,
} from "@codemirror/state";
import {
  Decoration,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import type { Patch } from "@patchwork/crdt";
import type { Session } from "@patchwork/sync";
import { authorship } from "./authorship";

/** Marks transactions that come from the session, so they are not sent back to it. */
const fromSession = Annotation.define<boolean>();

// ---- Remote cursors

interface RemoteCursor {
  name: string;
  color: string;
  anchor: number;
  head: number;
}

class CaretWidget extends WidgetType {
  constructor(
    private name: string,
    private color: string,
    private at: number,
  ) {
    super();
  }

  override eq(other: CaretWidget) {
    return other.name === this.name && other.color === this.color && other.at === this.at;
  }

  override toDOM() {
    const caret = document.createElement("span");
    caret.className = "remote-caret";
    caret.style.setProperty("--peer", this.color);
    const label = document.createElement("span");
    label.textContent = this.name;
    caret.append(label);
    return caret;
  }
}

const setCursors = StateEffect.define<RemoteCursor[]>();

const remoteCursors = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, tr) {
    decorations = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (!effect.is(setCursors)) continue;
      const ranges: Range<Decoration>[] = [];
      for (const { name, color, anchor, head } of effect.value) {
        if (anchor !== head) {
          const style = `background-color: ${color}40`;
          const [from, to] = [Math.min(anchor, head), Math.max(anchor, head)];
          ranges.push(Decoration.mark({ attributes: { style } }).range(from, to));
        }
        const widget = new CaretWidget(name, color, head);
        ranges.push(Decoration.widget({ widget, side: 1 }).range(head));
      }
      decorations = Decoration.set(ranges, true);
    }
    return decorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// ---- Appearance

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "var(--editor-size, 15px)", color: "var(--ink)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-code), monospace", lineHeight: "1.65" },
  ".cm-content": { padding: "20px 0 40vh", caretColor: "var(--ink)" },
  ".cm-line": { padding: "0 24px 0 12px" },
  ".cm-gutters": { background: "transparent", border: "none", color: "var(--muted)" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 4px 0 16px", fontSize: "12px", opacity: 0.7 },
  ".cm-foldGutter .cm-gutterElement": { cursor: "pointer", opacity: 0, transition: "opacity 0.15s" },
  ".cm-gutters:hover .cm-foldGutter .cm-gutterElement": { opacity: 1 },
  ".cm-foldPlaceholder": { background: "var(--paper)", borderColor: "var(--line)", color: "inherit" },
  // Translucent, because the selection is drawn underneath.
  ".cm-activeLine": { background: "color-mix(in srgb, var(--ink) 4%, transparent)" },
  ".cm-activeLineGutter": { background: "transparent", color: "var(--ink)", opacity: 1 },
  ".cm-cursor": { borderLeftColor: "var(--ink)", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
    { background: "color-mix(in srgb, var(--indigo) 22%, transparent)" },
  ".cm-panels": { background: "var(--paper)", color: "var(--ink)" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--line)" },
  ".cm-panel.cm-search": { padding: "10px 36px 8px 14px", fontFamily: "var(--font-ui)" },
  ".cm-panel.cm-search label": { fontSize: "13px" },
  ".cm-panel.cm-search [name=close]": { fontSize: "20px", padding: "4px 10px" },
  ".cm-textfield": {
    background: "var(--sheet)",
    border: "1px solid var(--line)",
    borderRadius: "6px",
    padding: "4px 8px",
    fontSize: "13px",
  },
  ".cm-button": {
    background: "var(--sheet)",
    border: "1px solid var(--line)",
    borderRadius: "6px",
    padding: "4px 10px",
    fontSize: "13px",
  },
  ".cm-searchMatch, .cm-selectionMatch": {
    background: "color-mix(in srgb, var(--ochre) 28%, transparent)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    background: "color-mix(in srgb, var(--ochre) 60%, transparent)",
  },
  ".cm-tooltip": {
    background: "var(--sheet)",
    border: "1px solid var(--line)",
    borderRadius: "8px",
    boxShadow: "0 8px 24px rgb(0 0 0 / 0.16)",
    overflow: "hidden",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "inherit", maxHeight: "17em" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "4px 12px" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    background: "var(--indigo)",
    color: "var(--on-indigo)",
  },
  ".cm-completionDetail": { fontStyle: "normal", opacity: 0.7 },
  ".cm-placeholder": { color: "var(--muted)" },
});

const colors = HighlightStyle.define([
  { tag: t.heading, fontWeight: "600", color: "var(--indigo)" },
  { tag: t.strong, fontWeight: "600" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: [t.link, t.url], color: "var(--indigo)" },
  { tag: [t.keyword, t.bool, t.null, t.self], color: "var(--plum)" },
  { tag: [t.string, t.regexp, t.monospace], color: "var(--moss)" },
  { tag: [t.number, t.typeName, t.className, t.attributeName], color: "var(--ochre)" },
  { tag: [t.function(t.variableName), t.tagName, t.definition(t.variableName)], color: "var(--indigo)" },
  { tag: [t.comment, t.meta, t.processingInstruction, t.quote], color: "var(--muted)" },
  { tag: t.invalid, color: "var(--madder)" },
]);

// ---- Binding

function toChangeSet(length: number, patches: Patch[]): ChangeSet {
  let changes = ChangeSet.empty(length);
  for (const { index, remove, insert } of patches) {
    const next = ChangeSet.of({ from: index, to: index + remove, insert }, changes.newLength);
    changes = changes.compose(next);
  }
  return changes;
}

/**
 * Connect a CodeMirror view to a session. CodeMirror only displays text: its own history is left
 * out, because undo has to skip other people's edits and the session handles that.
 */
export function createEditor(
  parent: HTMLElement,
  session: Session,
  language: Extension,
  extensions: Extension,
): { view: EditorView; destroy: () => void } {
  const undo = () => (session.undo(), true);
  const redo = () => (session.redo(), true);

  const sendToSession = EditorView.updateListener.of((update) => {
    let needsResync = false;
    for (const tr of update.transactions) {
      if (!tr.docChanged || tr.annotation(fromSession)) continue;
      // Changes come in document order, so by the time one is applied, `fromB` is its offset.
      tr.changes.iterChanges((fromA, toA, fromB, _toB, inserted) => {
        const text = inserted.toString();
        session.edit(fromB, fromB + (toA - fromA), text);
        needsResync ||= /[\0\p{Surrogate}]/u.test(text);
      });
    }
    // The session replaces characters it cannot store, so show what it actually kept.
    if (needsResync) queueMicrotask(resync);
    // Losing focus changes nothing: using a button should not hide this person from the others.
    if (update.view.hasFocus && (update.selectionSet || update.docChanged || update.focusChanged)) {
      const { anchor, head } = update.state.selection.main;
      session.setSelection({ anchor, head });
    }
  });

  const view = new EditorView({
    parent,
    doc: session.text,
    extensions: [
      lineNumbers(),
      foldGutter({ openText: "▾", closedText: "▸" }),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      drawSelection(),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      autocompletion({ icons: false }),
      search({ top: true }),
      highlightSelectionMatches(),
      extensions,
      EditorView.contentAttributes.of({ "aria-label": "Document text" }),
      // Before the default keys, so that a language can override them.
      language,
      placeholder("Start writing. Anyone with the link can join in."),
      // With Caps Lock on, Shift gives a lowercase "z", which the keymap takes for plain undo.
      // Highest precedence, because all keymaps share one handler that is registered earlier.
      Prec.highest(
        EditorView.domEventHandlers({
          keydown(event) {
            const mod = event.ctrlKey || event.metaKey;
            if (!mod || !event.shiftKey || event.altKey || event.key !== "z") return false;
            event.preventDefault();
            return redo();
          },
        }),
      ),
      EditorView.domEventHandlers({
        // Undo and redo from the browser's own menu
        beforeinput(event) {
          if (event.inputType === "historyUndo") undo();
          else if (event.inputType === "historyRedo") redo();
          else return false;
          event.preventDefault();
          return true;
        },
      }),
      keymap.of([
        { key: "Mod-z", run: undo, shift: redo, preventDefault: true },
        { key: "Mod-y", run: redo, preventDefault: true },
        ...closeBracketsKeymap,
        ...foldKeymap,
        ...searchKeymap,
        ...defaultKeymap,
        indentWithTab,
      ]),
      theme,
      syntaxHighlighting(colors),
      authorship,
      remoteCursors,
      sendToSession,
    ],
  });

  function resync() {
    const text = session.text;
    if (view.state.doc.toString() === text) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
      selection: { anchor: Math.min(view.state.selection.main.head, text.length) },
      annotations: fromSession.of(true),
    });
  }

  const stopPatches = session.on("patches", (patches, cause) => {
    const last = patches[patches.length - 1];
    view.dispatch({
      changes: toChangeSet(view.state.doc.length, patches),
      annotations: fromSession.of(true),
      ...(cause === "undo" && {
        selection: { anchor: last.index + last.insert.length },
        scrollIntoView: true,
      }),
    });
  });

  // Wait a frame: sessions also report changes in the middle of a CodeMirror update, when
  // dispatching is not allowed.
  let frame = 0;
  let shown = "[]";
  const stopChange = session.on("change", () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const cursors = session.peerSelections().map(({ peer, anchor, head }) => ({
        name: peer.name,
        color: peer.color,
        anchor,
        head,
      }));
      const key = JSON.stringify(cursors);
      if (key === shown) return;
      shown = key;
      view.dispatch({ effects: setCursors.of(cursors) });
    });
  });

  return {
    view,
    destroy() {
      stopPatches();
      stopChange();
      cancelAnimationFrame(frame);
      view.destroy();
    },
  };
}
