import type { Id } from "./types";

const MAX_CHUNK = 512;

export interface Element {
  readonly id: Id;
  /** One code point, so one or two UTF-16 units. Empty once deleted. */
  char: string;
  deleted: boolean;
  chunk: Chunk;
}

interface Chunk {
  items: Element[];
  /** UTF-16 length of the visible elements. */
  length: number;
}

/**
 * Ordered list of elements, tombstones included, split into chunks that cache their visible
 * length. Converting between offsets and elements skips whole chunks rather than walking the
 * document one character at a time.
 */
export class Sequence {
  private chunks: Chunk[] = [{ items: [], length: 0 }];
  length = 0;

  /** Insert after `prev`, first stepping over elements for which `skip` returns true. */
  insertAfter(prev: Element | null, id: Id, char: string, skip: (el: Element) => boolean): Element {
    let c = prev ? this.chunks.indexOf(prev.chunk) : 0;
    let i = prev ? prev.chunk.items.indexOf(prev) + 1 : 0;
    for (;;) {
      const { items } = this.chunks[c];
      while (i < items.length && skip(items[i])) i++;
      if (i < items.length || c === this.chunks.length - 1) break;
      c++;
      i = 0;
    }
    const chunk = this.chunks[c];
    const el: Element = { id, char, deleted: false, chunk };
    chunk.items.splice(i, 0, el);
    this.resize(chunk, char.length);
    this.splitIfFull(c);
    return el;
  }

  /** Append while loading a saved document. */
  push(id: Id, char: string, deleted: boolean): Element {
    let chunk = this.chunks[this.chunks.length - 1];
    if (chunk.items.length >= MAX_CHUNK / 2) {
      chunk = { items: [], length: 0 };
      this.chunks.push(chunk);
    }
    const el: Element = { id, char: deleted ? "" : char, deleted, chunk };
    chunk.items.push(el);
    this.resize(chunk, el.char.length);
    return el;
  }

  delete(el: Element): void {
    this.resize(el.chunk, -el.char.length);
    el.deleted = true;
    el.char = "";
  }

  /** Visible offset of the left edge of `el`. */
  offsetOf(el: Element): number {
    let offset = 0;
    for (const chunk of this.chunks) {
      if (chunk === el.chunk) break;
      offset += chunk.length;
    }
    for (const item of el.chunk.items) {
      if (item === el) break;
      offset += item.char.length;
    }
    return offset;
  }

  /** Visible element covering UTF-16 unit `index`, with the offset where it starts. */
  at(index: number): { el: Element; start: number } | null {
    if (index < 0 || index >= this.length) return null;
    let start = 0;
    for (const chunk of this.chunks) {
      if (index >= start + chunk.length) {
        start += chunk.length;
        continue;
      }
      for (const el of chunk.items) {
        if (index < start + el.char.length) return { el, start };
        start += el.char.length;
      }
    }
    return null;
  }

  /** Visible elements that overlap `[from, to)`. */
  range(from: number, to: number): Element[] {
    const found: Element[] = [];
    let start = 0;
    for (const chunk of this.chunks) {
      if (start >= to) break;
      if (start + chunk.length <= from) {
        start += chunk.length;
        continue;
      }
      for (const el of chunk.items) {
        const end = start + el.char.length;
        if (!el.deleted && end > from && start < to) found.push(el);
        start = end;
      }
    }
    return found;
  }

  *[Symbol.iterator](): Iterator<Element> {
    for (const chunk of this.chunks) yield* chunk.items;
  }

  private resize(chunk: Chunk, by: number): void {
    chunk.length += by;
    this.length += by;
  }

  private splitIfFull(index: number): void {
    const chunk = this.chunks[index];
    if (chunk.items.length <= MAX_CHUNK) return;
    const right: Chunk = { items: chunk.items.splice(MAX_CHUNK / 2), length: 0 };
    for (const el of right.items) {
      el.chunk = right;
      right.length += el.char.length;
    }
    chunk.length -= right.length;
    this.chunks.splice(index + 1, 0, right);
  }
}
