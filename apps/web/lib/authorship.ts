import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { Session } from "@patchwork/sync";
import { COLORS } from "./local";

interface AuthoredRange {
  from: number;
  to: number;
  color: string;
  name: string;
}

const setAuthors = StateEffect.define<AuthoredRange[]>();

const field = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    marks = marks.map(tr.changes);
    for (const effect of tr.effects) {
      if (!effect.is(setAuthors)) continue;
      marks = Decoration.set(
        effect.value.map(({ from, to, color, name }) =>
          Decoration.mark({
            attributes: { style: `background-color: ${color}30`, title: name },
          }).range(from, to),
        ),
      );
    }
    return marks;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export const authorship: Extension = field;

/** Client ids are random, so a simple sum spreads them well enough. */
const colorFor = (client: string) =>
  COLORS[[...client].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];

/** Color text by who wrote it. Names are known only for people who are here now. */
export function showAuthors(view: EditorView, session: Session): void {
  const ranges = session.authors().map(({ from, to, client }) => {
    if (client === session.clientId) return { from, to, color: session.user.color, name: "You" };
    const peer = session.peers.get(client);
    return peer
      ? { from, to, color: peer.color, name: peer.name }
      : { from, to, color: colorFor(client), name: "An earlier session" };
  });
  const { length } = view.state.doc;
  if (ranges.length && ranges[ranges.length - 1].to !== length) return; // an update is on its way
  view.dispatch({ effects: setAuthors.of(ranges) });
}

export const hideAuthors = (view: EditorView): void =>
  view.dispatch({ effects: setAuthors.of([]) });
