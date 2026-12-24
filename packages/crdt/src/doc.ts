import { Sequence, type Element } from "./sequence";
import {
  compareIds,
  idKey,
  type DocState,
  type Id,
  type Op,
  type Patch,
  type VersionVector,
} from "./types";

export interface LocalChange {
  ops: Op[];
  patches: Patch[];
}

/** `ops` holds what was integrated, in order. It can include earlier ops that were waiting. */
export type RemoteChange = LocalChange;

/**
 * Text CRDT: a Replicated Growable Array.
 *
 * Each character has a globally unique id and remembers the character it was typed after. When
 * several characters share a left neighbour, they are ordered by descending id. Everything typed
 * after a character has a larger timestamp than it, so stepping over larger ids also steps over
 * the whole subtree of a winning sibling. Deletes only leave tombstones. The result therefore
 * depends on the set of operations and not on the order in which they arrive.
 */
export class TextDoc {
  private seq = new Sequence();
  private index = new Map<string, Element>();
  private clock = 0;
  private seen: VersionVector = {};
  /** Ops that arrived before something they depend on: client -> seq -> op. */
  private waiting = new Map<string, Map<number, Op>>();

  constructor(readonly client: string) {}

  get length(): number {
    return this.seq.length;
  }

  get vector(): VersionVector {
    return { ...this.seen };
  }

  get waitingCount(): number {
    let n = 0;
    for (const ops of this.waiting.values()) n += ops.size;
    return n;
  }

  toString(): string {
    let text = "";
    for (const el of this.seq) text += el.char;
    return text;
  }

  // ---- Local edits

  /** Replace `[from, to)` with `text`, returning the operations to send to other replicas. */
  replace(from: number, to: number, text: string): LocalChange & { inserted: Id[]; deleted: Deleted[] } {
    if (from < 0 || to < from || to > this.length) {
      throw new RangeError(`Range ${from}-${to} is outside a document of length ${this.length}`);
    }
    // Offsets may fall inside a surrogate pair (😀 and 😁 share their first half). Widen to
    // whole code points, because the CRDT must never hold half a character.
    const tail = to > 0 ? this.seq.at(to - 1) : null;
    if (tail && tail.start + tail.el.char.length > to) {
      text += tail.el.char.slice(to - tail.start);
      to = tail.start + tail.el.char.length;
    }
    const head = this.seq.at(from);
    if (head && head.start < from) {
      text = head.el.char.slice(0, from - head.start) + text;
      from = head.start;
    }

    const ops: Op[] = [];
    const patches: Patch[] = [];
    const left = from > 0 ? this.seq.at(from - 1)!.el : null;
    const doomed = this.seq.range(from, to);
    const deleted = doomed.map((el) => ({ id: el.id, char: el.char }));
    for (const el of doomed) ops.push(this.deleteElement(el));
    if (to > from) patches.push({ index: from, remove: to - from, insert: "" });

    const inserted: Id[] = [];
    const clean = sanitize(text);
    let prev = left;
    for (const char of clean) {
      const { op, el } = this.insertElement(prev, char);
      ops.push(op);
      inserted.push(el.id);
      prev = el;
    }
    if (clean) patches.push({ index: from, remove: 0, insert: clean });
    return { ops, patches, inserted, deleted };
  }

  /** Delete by id. Ids that are already gone are skipped. */
  deleteIds(ids: Id[]): LocalChange & { deleted: Deleted[] } {
    const change = { ops: [] as Op[], patches: [] as Patch[], deleted: [] as Deleted[] };
    for (const id of ids) {
      const el = this.index.get(idKey(id));
      if (!el || el.deleted) continue;
      change.deleted.push({ id, char: el.char });
      change.patches.push({ index: this.seq.offsetOf(el), remove: el.char.length, insert: "" });
      change.ops.push(this.deleteElement(el));
    }
    return change;
  }

  /** Insert `char` where the (possibly deleted) character `id` is, under a new id. */
  insertAt(id: Id, char: string): LocalChange & { id: Id } {
    const anchor = this.index.get(idKey(id));
    if (!anchor) throw new Error(`Unknown character ${idKey(id)}`);
    const { op, el } = this.insertElement(anchor, char);
    return {
      ops: [op],
      patches: [{ index: this.seq.offsetOf(el), remove: 0, insert: char }],
      id: el.id,
    };
  }

  // ---- Remote edits

  /**
   * Integrate operations from other replicas. Duplicates are ignored, and operations that arrive
   * early wait for the ones they depend on, so any delivery order is safe.
   */
  apply(ops: Iterable<Op>): RemoteChange {
    const change: RemoteChange = { ops: [], patches: [] };
    for (const op of ops) {
      if (op.seq <= this.seenFrom(op.client)) continue;
      if (this.isReady(op)) {
        this.integrate(op, change);
        if (this.waiting.size) this.drain(change);
      } else {
        let queue = this.waiting.get(op.client);
        if (!queue) this.waiting.set(op.client, (queue = new Map()));
        queue.set(op.seq, op);
      }
    }
    return change;
  }

  private drain(change: RemoteChange): void {
    for (let progress = true; progress; ) {
      progress = false;
      for (const [client, queue] of this.waiting) {
        for (;;) {
          const op = queue.get(this.seenFrom(client) + 1);
          if (!op || !this.isReady(op)) break;
          queue.delete(op.seq);
          this.integrate(op, change);
          progress = true;
        }
        if (queue.size === 0) this.waiting.delete(client);
      }
    }
  }

  private seenFrom(client: string): number {
    return Object.hasOwn(this.seen, client) ? this.seen[client] : 0;
  }

  private isReady(op: Op): boolean {
    if (op.seq !== this.seenFrom(op.client) + 1) return false;
    const needs = op.type === "ins" ? op.after : op.target;
    return needs === null || this.index.has(idKey(needs));
  }

  private integrate(op: Op, change: RemoteChange): void {
    this.seen[op.client] = op.seq;
    this.clock = Math.max(this.clock, op.ts);
    change.ops.push(op);
    if (op.type === "ins") {
      const id: Id = [op.ts, op.client];
      if (this.index.has(idKey(id))) return;
      const el = this.place(op.after && this.index.get(idKey(op.after))!, id, op.char);
      pushPatch(change.patches, { index: this.seq.offsetOf(el), remove: 0, insert: op.char });
    } else {
      const el = this.index.get(idKey(op.target))!;
      if (el.deleted) return;
      pushPatch(change.patches, {
        index: this.seq.offsetOf(el),
        remove: el.char.length,
        insert: "",
      });
      this.seq.delete(el);
    }
  }

  /** Who wrote what: consecutive ranges of the visible text with the client that inserted them. */
  authors(): AuthorRange[] {
    const ranges: AuthorRange[] = [];
    let offset = 0;
    for (const { id, char, deleted } of this.seq) {
      if (deleted) continue;
      const last = ranges[ranges.length - 1];
      if (last?.client === id[1]) last.to += char.length;
      else ranges.push({ from: offset, to: offset + char.length, client: id[1] });
      offset += char.length;
    }
    return ranges;
  }

  // ---- Cursors

  /** Id of the character left of `offset`: a position that survives concurrent edits. */
  anchorAt(offset: number): Id | null {
    return this.seq.at(Math.min(offset, this.length) - 1)?.el.id ?? null;
  }

  /** Current offset of an anchor, or `null` if its character has not arrived yet. */
  resolveAnchor(anchor: Id | null): number | null {
    if (!anchor) return 0;
    const el = this.index.get(idKey(anchor));
    return el ? this.seq.offsetOf(el) + el.char.length : null;
  }

  // ---- Serialisation

  toState(): DocState {
    const clients: string[] = [];
    const numbers = new Map<string, number>();
    const runs: DocState["runs"] = [];
    let next = 0; // timestamp that would continue the current run
    for (const { id, char, deleted } of this.seq) {
      let client = numbers.get(id[1]);
      if (client === undefined) {
        numbers.set(id[1], (client = clients.length));
        clients.push(id[1]);
      }
      const run = runs[runs.length - 1];
      if (run && run[0] === client && next === id[0] && (typeof run[2] === "number") === deleted) {
        run[2] = typeof run[2] === "number" ? run[2] + 1 : run[2] + char;
      } else {
        runs.push([client, id[0], deleted ? 1 : char]);
      }
      next = id[0] + 1;
    }
    return { v: 1, clock: this.clock, vector: this.vector, clients, runs };
  }

  static fromState(client: string, state: DocState): TextDoc {
    const doc = new TextDoc(client);
    doc.clock = state.clock;
    doc.seen = { ...state.vector };
    for (const [clientIndex, firstTs, content] of state.runs) {
      const owner = state.clients[clientIndex];
      let ts = firstTs;
      const load = (char: string, deleted: boolean) => {
        const id: Id = [ts++, owner];
        doc.index.set(idKey(id), doc.seq.push(id, char, deleted));
      };
      if (typeof content === "number") for (let i = 0; i < content; i++) load("", true);
      else for (const char of content) load(char, false);
    }
    return doc;
  }

  // ---- Internals

  private place(after: Element | null, id: Id, char: string): Element {
    const el = this.seq.insertAfter(after, id, char, (other) => compareIds(other.id, id) > 0);
    this.index.set(idKey(id), el);
    return el;
  }

  private nextOp() {
    const seq = this.seenFrom(this.client) + 1;
    this.seen[this.client] = seq;
    return { client: this.client, seq, ts: ++this.clock };
  }

  private insertElement(after: Element | null, char: string): { op: Op; el: Element } {
    const base = this.nextOp();
    const el = this.place(after, [base.ts, this.client], char);
    return { op: { type: "ins", ...base, after: after && after.id, char }, el };
  }

  private deleteElement(el: Element): Op {
    this.seq.delete(el);
    return { type: "del", ...this.nextOp(), target: el.id };
  }
}

export interface AuthorRange {
  from: number;
  to: number;
  client: string;
}

export interface Deleted {
  id: Id;
  char: string;
}

/**
 * Replace what Postgres cannot store as text (NUL, unpaired surrogates), and carriage returns,
 * which editors would turn into line breaks of a different length. Keeps the text's length.
 */
export function sanitize(text: string): string {
  return text.replaceAll("\r", "\n").replace(/[\0\p{Surrogate}]/gu, "\uFFFD");
}

/** Append a patch, merging it with the previous one when both are part of the same run. */
export function pushPatch(patches: Patch[], patch: Patch): void {
  const last = patches[patches.length - 1];
  if (last && !last.remove && !patch.remove && patch.index === last.index + last.insert.length) {
    last.insert += patch.insert;
  } else if (last && !last.insert && !patch.insert && patch.index === last.index) {
    last.remove += patch.remove;
  } else if (last && !last.insert && !patch.insert && patch.index + patch.remove === last.index) {
    last.index = patch.index;
    last.remove += patch.remove;
  } else {
    patches.push(patch);
  }
}

export function applyPatches(text: string, patches: Patch[]): string {
  for (const { index, remove, insert } of patches) {
    text = text.slice(0, index) + insert + text.slice(index + remove);
  }
  return text;
}
