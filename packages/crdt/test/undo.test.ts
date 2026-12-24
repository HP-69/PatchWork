import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyPatches, diffLines, diffToPatches, TextDoc, UndoManager, type Op } from "../src";
import { CLIENTS, edit, shuffled } from "./helpers";

function editor(name: string) {
  const doc = new TextDoc(name);
  const undo = new UndoManager(() => doc);
  let now = 0;
  return {
    doc,
    undo,
    /** Each edit is its own undo step unless `gap` is small. */
    edit(from: number, to: number, text: string, gap = 1000) {
      const change = doc.replace(from, to, text);
      undo.record(change, (now += gap));
      return change.ops;
    },
  };
}

describe("undo and redo", () => {
  test("undoing everything then redoing everything retraces the history", async () => {
    await fc.assert(
      fc.property(fc.array(edit, { maxLength: 20 }), (edits) => {
        const { doc, undo, edit: run } = editor("a");
        const history = [""];
        for (const e of edits) {
          const from = Math.floor(e.at * doc.length);
          if (run(from, Math.min(doc.length, from + e.remove), e.insert).length) {
            history.push(doc.toString());
          }
        }
        for (let i = history.length - 2; i >= 0; i--) {
          const before = doc.toString();
          const change = undo.undo()!;
          expect(doc.toString()).toBe(history[i]);
          expect(applyPatches(before, change.patches)).toBe(history[i]);
        }
        expect(undo.undo()).toBeNull();
        for (let i = 1; i < history.length; i++) {
          undo.redo();
          expect(doc.toString()).toBe(history[i]);
        }
        expect(undo.redo()).toBeNull();
      }),
      { numRuns: 300 },
    );
  });

  test("undo removes only my changes and replicas still agree", async () => {
    await fc.assert(
      fc.property(fc.array(fc.tuple(fc.boolean(), edit), { maxLength: 30 }), (script) => {
        const me = editor("me");
        const peer = new TextDoc("peer");
        let typedByPeer = 0;
        for (const [mine, e] of script) {
          const at = Math.floor(e.at * me.doc.length);
          if (mine) {
            peer.apply(me.edit(at, Math.min(me.doc.length, at + e.remove), e.insert));
          } else {
            // The peer only inserts, so all of their text must survive my undos.
            const word = "P".repeat(e.remove);
            typedByPeer += word.length;
            me.doc.apply(peer.replace(whole(peer, at), whole(peer, at), word).ops);
          }
        }
        for (let c = me.undo.undo(); c; c = me.undo.undo()) peer.apply(c.ops);
        expect(me.doc.toString()).toBe("P".repeat(typedByPeer));
        expect(peer.toString()).toBe(me.doc.toString());
      }),
      { numRuns: 300 },
    );
  });

  test("everyone can edit, delete and undo at once, in any delivery order", async () => {
    const who = fc.nat({ max: CLIENTS.length - 1 });
    const action = fc.oneof(
      { weight: 4, arbitrary: edit },
      { weight: 3, arbitrary: fc.record({ kind: fc.constantFrom("undo", "redo"), client: who }) },
      { weight: 2, arbitrary: fc.record({ kind: fc.constant("sync"), client: who, from: who }) },
    );
    await fc.assert(
      fc.property(fc.array(action, { maxLength: 50 }), fc.gen(), (script, gen) => {
        const people = CLIENTS.map(editor);
        const known: Op[][] = CLIENTS.map(() => []);
        const all: Op[] = [];
        for (const step of script) {
          const { doc, undo, edit: run } = people[step.client];
          if ("from" in step) {
            known[step.client].push(...doc.apply(known[step.from]).ops);
            continue;
          }
          let ops: Op[];
          if ("insert" in step) {
            const at = Math.floor(step.at * doc.length);
            ops = run(at, Math.min(doc.length, at + step.remove), step.insert);
          } else {
            ops = (step.kind === "undo" ? undo.undo() : undo.redo())?.ops ?? [];
            // Neither may ever remove a character that someone else typed.
            for (const op of ops) if (op.type === "del") expect(op.target[1]).toBe(doc.client);
          }
          known[step.client].push(...ops);
          all.push(...ops);
        }
        const reference = new TextDoc("ref");
        reference.apply(all);
        expect(reference.waitingCount).toBe(0);
        for (const { doc } of people) {
          doc.apply(gen(shuffled, all));
          expect(doc.toState()).toEqual(reference.toState());
        }
      }),
      { numRuns: 500 },
    );
  });

  test("fast typing is one step, and deleting starts another", () => {
    const { doc, undo, edit: run } = editor("a");
    for (const [i, char] of [..."hello"].entries()) run(i, i, char, 50);
    run(4, 5, "", 50);
    run(3, 4, "", 50);
    expect(doc.toString()).toBe("hel");
    undo.undo();
    expect(doc.toString()).toBe("hello");
    undo.undo();
    expect(doc.toString()).toBe("");
  });

  test("an entry whose text someone else deleted is skipped", () => {
    const me = editor("me");
    const peer = new TextDoc("peer");
    peer.apply(me.edit(0, 0, "keep"));
    peer.apply(me.edit(4, 4, "gone"));
    me.doc.apply(peer.replace(4, 8, "").ops);
    me.undo.undo();
    expect(me.doc.toString()).toBe("");
  });

  test("a new edit clears the redo stack", () => {
    const { undo, edit: run } = editor("a");
    run(0, 0, "a");
    undo.undo();
    run(0, 0, "b");
    expect(undo.canRedo).toBe(false);
  });
});

/** Move an offset off the middle of a surrogate pair. */
function whole(doc: TextDoc, at: number): number {
  return doc.resolveAnchor(doc.anchorAt(at))!;
}

describe("diff", () => {
  const lines = fc
    .array(fc.constantFrom("", "a", "b", "c", "dd"), { maxLength: 12 })
    .map((l) => l.join("\n"));

  test("patches turn one text into the other", async () => {
    await fc.assert(
      fc.property(lines, lines, (a, b) => {
        expect(applyPatches(a, diffToPatches(a, b))).toBe(b);
      }),
      { numRuns: 2000 },
    );
  });

  test("unchanged lines are left alone", () => {
    expect(diffToPatches("a\nb\nc\nd", "a\nB\nc\nd")).toEqual([
      { index: 2, remove: 2, insert: "" },
      { index: 2, remove: 0, insert: "B\n" },
    ]);
    expect(diffLines("a\nb", "a\nc").map((p) => p.kind)).toEqual(["same", "remove", "add"]);
  });
});
