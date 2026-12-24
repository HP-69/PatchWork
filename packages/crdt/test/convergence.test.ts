import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyPatches, sanitize, TextDoc, type Op } from "../src";
import { edit, simulate, steps } from "./helpers";

const RUNS = { numRuns: 400 };

const shuffled = (ops: Op[]) => fc.shuffledSubarray(ops, { minLength: ops.length });

describe("eventual consistency", () => {
  test("every replica converges whatever order the operations arrive in", async () => {
    await fc.assert(
      fc.property(steps, fc.gen(), (script, gen) => {
        const { docs, all } = simulate(script);
        // A fresh replica that receives everything in creation order is the reference.
        const reference = new TextDoc("ref");
        reference.apply(all);
        expect(reference.waitingCount).toBe(0);
        for (const doc of docs) {
          doc.apply(gen(shuffled, all));
          expect(doc.toString()).toBe(reference.toString());
          expect(doc.vector).toEqual(reference.vector);
          expect(doc.toState()).toEqual(reference.toState());
        }
      }),
      RUNS,
    );
  });

  test("delivering operations more than once changes nothing", async () => {
    await fc.assert(
      fc.property(steps, fc.gen(), (script, gen) => {
        const { all } = simulate(script);
        const once = new TextDoc("x");
        once.apply(all);
        const many = new TextDoc("y");
        for (let i = 0; i < 3; i++) many.apply(gen(shuffled, all));
        expect(many.toString()).toBe(once.toString());
        expect(many.waitingCount).toBe(0);
      }),
      RUNS,
    );
  });

  test("patches turn the old text into the new text", async () => {
    await fc.assert(
      fc.property(steps, fc.gen(), (script, gen) => {
        const { all } = simulate(script);
        const doc = new TextDoc("x");
        let shadow = "";
        const order = gen(shuffled, all);
        for (let i = 0; i < order.length; i += 7) {
          shadow = applyPatches(shadow, doc.apply(order.slice(i, i + 7)).patches);
          expect(shadow).toBe(doc.toString());
          expect(shadow.length).toBe(doc.length);
        }
      }),
      RUNS,
    );
  });

  test("a saved document loads and keeps merging like the original", async () => {
    await fc.assert(
      fc.property(steps, fc.double({ min: 0, max: 1, noNaN: true }), (script, cut) => {
        const { all } = simulate(script);
        const half = Math.floor(all.length * cut);
        const doc = new TextDoc("x");
        doc.apply(all.slice(0, half));
        const loaded = TextDoc.fromState("x", JSON.parse(JSON.stringify(doc.toState())));
        expect(loaded.toString()).toBe(doc.toString());
        for (const d of [doc, loaded]) d.apply(all.slice(half));
        expect(loaded.toState()).toEqual(doc.toState());
      }),
      RUNS,
    );
  });
});

describe("local edits", () => {
  test("a single replica behaves like a plain string", async () => {
    await fc.assert(
      fc.property(fc.array(edit, { maxLength: 60 }), (edits) => {
        const doc = new TextDoc("solo");
        let model = "";
        for (const e of edits) {
          const from = Math.floor(e.at * model.length);
          const to = Math.min(model.length, from + e.remove);
          model = model.slice(0, from) + e.insert + model.slice(to);
          doc.replace(from, to, e.insert);
          // Cutting an emoji in half leaves a stray surrogate, which the document replaces.
          model = sanitize(model);
          expect(doc.toString()).toBe(model);
        }
      }),
      RUNS,
    );
  });

  test("a local edit lands exactly at the cursor, even in merged text", async () => {
    await fc.assert(
      fc.property(steps, edit, (script, e) => {
        for (const doc of simulate(script).docs) {
          const before = doc.toString();
          const at = doc.resolveAnchor(doc.anchorAt(Math.floor(e.at * doc.length)))!;
          const { patches } = doc.replace(at, at, e.insert);
          expect(doc.toString()).toBe(before.slice(0, at) + e.insert + before.slice(at));
          expect(applyPatches(before, patches)).toBe(doc.toString());
        }
      }),
      RUNS,
    );
  });

  test("swapping one emoji for another that shares a surrogate stays whole", () => {
    const doc = new TextDoc("a");
    doc.replace(0, 0, "x😀y");
    doc.replace(2, 3, "😁"[1]);
    expect(doc.toString()).toBe("x😁y");
  });

  test("characters that cannot be stored are replaced", () => {
    const doc = new TextDoc("a");
    doc.replace(0, 0, "a\0b\ud83d\r");
    expect(doc.toString()).toBe("a\uFFFDb\uFFFD\n");
  });

  test("chunks split correctly in long documents", () => {
    const doc = new TextDoc("a");
    let model = "";
    for (let i = 0; i < 4000; i++) {
      const at = (i * 7919) % (model.length + 1);
      const char = String.fromCharCode(97 + (i % 26));
      doc.replace(at, at, char);
      model = model.slice(0, at) + char + model.slice(at);
    }
    expect(doc.toString()).toBe(model);
    for (const at of [0, 1, 1999, 4000]) expect(doc.resolveAnchor(doc.anchorAt(at))).toBe(at);
  });
});

describe("merge behaviour", () => {
  test("words typed concurrently in the same place do not interleave", () => {
    const a = new TextDoc("a");
    const b = new TextDoc("b");
    const opsA = a.replace(0, 0, "hello").ops;
    const opsB = b.replace(0, 0, "world").ops;
    a.apply(opsB);
    b.apply(opsA);
    expect(a.toString()).toBe(b.toString());
    expect(["helloworld", "worldhello"]).toContain(a.toString());
  });

  test("text is attributed to whoever inserted it", () => {
    const a = new TextDoc("a");
    const b = new TextDoc("b");
    b.apply(a.replace(0, 0, "one 😀").ops);
    a.apply(b.replace(3, 4, "!!").ops);
    expect(a.authors()).toEqual([
      { from: 0, to: 3, client: "a" },
      { from: 3, to: 5, client: "b" },
      { from: 5, to: 7, client: "a" },
    ]);
  });

  test("anchors follow their character through remote edits", () => {
    const a = new TextDoc("a");
    const b = new TextDoc("b");
    b.apply(a.replace(0, 0, "one two").ops);
    const anchor = a.anchorAt(3);
    a.apply(b.replace(0, 0, ">> ").ops);
    expect(a.resolveAnchor(anchor)).toBe(6);
    a.replace(4, 6, "");
    expect(a.toString()).toBe(">> o two");
    expect(a.resolveAnchor(anchor)).toBe(4);
  });
});
