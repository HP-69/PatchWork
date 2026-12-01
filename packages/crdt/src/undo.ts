import { pushPatch, type Deleted, type LocalChange, type TextDoc } from "./doc";
import { idKey, type Id } from "./types";

interface Entry {
  inserted: Id[];
  deleted: Deleted[];
}

const GROUP_MS = 500;
const MAX_ENTRIES = 500;

/**
 * Undo/redo for one user. Entries hold only that user's own changes, and undoing one issues new
 * inverse operations, so other people's edits stay and every replica still converges.
 *
 * A deleted character cannot come back under its old id, so undoing a delete inserts a copy at
 * the tombstone. `copies` maps old ids to copies, which keeps older entries pointing at the text
 * they originally described.
 */
export class UndoManager {
  private undoStack: Entry[] = [];
  private redoStack: Entry[] = [];
  private copies = new Map<string, Id>();
  private lastRecord = -Infinity;

  /** `getDoc` is a function because syncing can swap in a new document object. */
  constructor(private getDoc: () => TextDoc) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  record(entry: Entry, now = Date.now()): void {
    if (!entry.inserted.length && !entry.deleted.length) return;
    this.redoStack = [];
    const last = this.undoStack[this.undoStack.length - 1];
    if (last && now - this.lastRecord < GROUP_MS && sameKind(last, entry)) {
      last.inserted.push(...entry.inserted);
      last.deleted.push(...entry.deleted);
    } else {
      this.undoStack.push({ inserted: [...entry.inserted], deleted: [...entry.deleted] });
      if (this.undoStack.length > MAX_ENTRIES) this.undoStack.shift();
    }
    this.lastRecord = now;
  }

  /** Make the next recorded change a separate undo step. */
  breakGroup(): void {
    this.lastRecord = -Infinity;
  }

  undo(): LocalChange | null {
    return this.step(this.undoStack, this.redoStack);
  }

  redo(): LocalChange | null {
    return this.step(this.redoStack, this.undoStack);
  }

  private step(from: Entry[], to: Entry[]): LocalChange | null {
    this.breakGroup();
    // Someone else may already have removed everything an entry touched. Skip those entries, so
    // that a key press always does something visible.
    for (let entry = from.pop(); entry; entry = from.pop()) {
      const { change, inverse } = this.invert(entry);
      if (!change.ops.length) continue;
      to.push(inverse);
      return change;
    }
    return null;
  }

  private invert(entry: Entry): { change: LocalChange; inverse: Entry } {
    const doc = this.getDoc();
    const removed = doc.deleteIds(entry.inserted.map((id) => this.resolve(id)));
    const change: LocalChange = { ops: removed.ops, patches: [] };
    for (const patch of removed.patches) pushPatch(change.patches, patch);
    const inserted: Id[] = [];
    for (const { id, char } of entry.deleted) {
      const copy = doc.insertAt(this.resolve(id), char);
      this.copies.set(idKey(this.resolve(id)), copy.id);
      inserted.push(copy.id);
      change.ops.push(...copy.ops);
      for (const patch of copy.patches) pushPatch(change.patches, patch);
    }
    return { change, inverse: { inserted, deleted: removed.deleted } };
  }

  private resolve(id: Id): Id {
    for (let copy = this.copies.get(idKey(id)); copy; copy = this.copies.get(idKey(id))) id = copy;
    return id;
  }
}

/** Typing groups with typing and deleting with deleting, never a mix. */
function sameKind(a: Entry, b: Entry): boolean {
  if (!a.deleted.length && !b.deleted.length) return true;
  return !a.inserted.length && !b.inserted.length;
}
