import * as fc from "fast-check";
import { TextDoc, type Op } from "../src";

export const CLIENTS = ["ana", "bo", "cy", "di"];

/** Short strings that include astral characters, since offsets are in UTF-16 units. */
export const text = fc.string({
  unit: fc.constantFrom("a", "b", "c", " ", "\n", "é", "😀", "😁"),
  minLength: 1,
  maxLength: 6,
});

/** The same operations in a random order. */
export const shuffled = (ops: Op[]) => fc.shuffledSubarray(ops, { minLength: ops.length });

export type Step =
  | { kind: "edit"; client: number; at: number; remove: number; insert: string }
  | { kind: "sync"; from: number; to: number };

const client = fc.nat({ max: CLIENTS.length - 1 });
const fraction = fc.double({ min: 0, max: 1, noNaN: true });

export const edit = fc.record({
  kind: fc.constant("edit" as const),
  client,
  at: fraction,
  remove: fc.nat({ max: 5 }),
  insert: fc.oneof({ weight: 3, arbitrary: text }, { weight: 1, arbitrary: fc.constant("") }),
});

export const steps = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: edit },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant("sync" as const), from: client, to: client }) },
  ),
  { minLength: 1, maxLength: 40 },
);

/** Run the steps on independent replicas. Clients that never sync keep working offline. */
export function simulate(script: Step[]) {
  const docs = CLIENTS.map((name) => new TextDoc(name));
  const known: Op[][] = CLIENTS.map(() => []);
  const all: Op[] = [];
  for (const step of script) {
    if (step.kind === "sync") {
      known[step.to].push(...docs[step.to].apply(known[step.from]).ops);
      continue;
    }
    const doc = docs[step.client];
    const from = Math.floor(step.at * doc.length);
    const to = Math.min(doc.length, from + step.remove);
    const { ops } = doc.replace(from, to, step.insert);
    known[step.client].push(...ops);
    all.push(...ops);
  }
  return { docs, all };
}
