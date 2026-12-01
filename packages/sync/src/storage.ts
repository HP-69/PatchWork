import type { DocState, Op } from "@patchwork/crdt";

/** Where a session keeps its offline copy. The web app uses IndexedDB, and tests use memory. */
export interface SessionStorage {
  /** `outbox` holds every op the server has not confirmed, including those of earlier visits. */
  load(docId: string): Promise<{ state: DocState | null; outbox: Op[] }>;
  saveState(docId: string, state: DocState): Promise<void>;
  addToOutbox(docId: string, ops: Op[]): Promise<void>;
  removeFromOutbox(docId: string, ops: Op[]): Promise<void>;
}

export class MemoryStorage implements SessionStorage {
  private states = new Map<string, string>();
  private outboxes = new Map<string, Map<string, Op>>();

  async load(docId: string) {
    const state = this.states.get(docId);
    return {
      state: state ? (JSON.parse(state) as DocState) : null,
      outbox: [...this.outbox(docId).values()],
    };
  }

  async saveState(docId: string, state: DocState) {
    this.states.set(docId, JSON.stringify(state));
  }

  async addToOutbox(docId: string, ops: Op[]) {
    for (const op of ops) this.outbox(docId).set(`${op.client}:${op.seq}`, op);
  }

  async removeFromOutbox(docId: string, ops: Op[]) {
    for (const op of ops) this.outbox(docId).delete(`${op.client}:${op.seq}`);
  }

  private outbox(docId: string) {
    let outbox = this.outboxes.get(docId);
    if (!outbox) this.outboxes.set(docId, (outbox = new Map()));
    return outbox;
  }
}
