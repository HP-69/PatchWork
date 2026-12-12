import type { DocState, Op, VersionVector } from "@patchwork/crdt";
import type { VersionInfo } from "@patchwork/sync";

export interface NewSnapshot {
  kind: "auto" | "manual";
  name: string | null;
  author: string | null;
  text: string;
  state: DocState;
}

/** Persistence for documents. Calls for one document never overlap: its room serialises them. */
export interface Store {
  /** Latest checkpoint plus the ops logged after it. */
  load(docId: string): Promise<{ state: DocState | null; ops: Op[] }>;
  /** Append to the log. Either every op is stored or none is. */
  append(docId: string, ops: Op[]): Promise<void>;
  /** Ops that a replica with this version vector has not seen, in log order. */
  missing(docId: string, vector: VersionVector): Promise<Op[]>;
  /** The whole log, or `null` if it has more than `limit` ops. */
  log(docId: string, limit: number): Promise<Op[] | null>;
  snapshot(docId: string, snapshot: NewSnapshot): Promise<void>;
  /** Newest first. */
  versions(docId: string): Promise<VersionInfo[]>;
  versionText(docId: string, id: string): Promise<string | null>;
  close(): Promise<void>;
}

export const VERSION_LIMIT = 50;

/** Keeps everything in memory. For tests, and for trying the app without Postgres. */
export class MemoryStore implements Store {
  private docs = new Map<
    string,
    { ops: Op[]; versions: (NewSnapshot & VersionInfo & { at: number })[] }
  >();
  private nextId = 1;

  async load(docId: string) {
    const { ops, versions } = this.doc(docId);
    const last = versions[versions.length - 1];
    return { state: last?.state ?? null, ops: ops.slice(last?.at ?? 0) };
  }

  async append(docId: string, ops: Op[]) {
    this.doc(docId).ops.push(...ops);
  }

  async missing(docId: string, vector: VersionVector) {
    return this.doc(docId).ops.filter((op) => op.seq > (vector[op.client] ?? 0));
  }

  async log(docId: string, limit: number) {
    const { ops } = this.doc(docId);
    return ops.length > limit ? null : [...ops];
  }

  async snapshot(docId: string, snapshot: NewSnapshot) {
    const doc = this.doc(docId);
    const createdAt = new Date().toISOString();
    doc.versions.push({ ...snapshot, id: String(this.nextId++), createdAt, at: doc.ops.length });
  }

  async versions(docId: string) {
    return this.doc(docId)
      .versions.slice(-VERSION_LIMIT)
      .reverse()
      .map(({ id, kind, name, author, createdAt }) => ({ id, kind, name, author, createdAt }));
  }

  async versionText(docId: string, id: string) {
    return this.doc(docId).versions.find((v) => v.id === id)?.text ?? null;
  }

  async close() {}

  private doc(docId: string) {
    let doc = this.docs.get(docId);
    if (!doc) this.docs.set(docId, (doc = { ops: [], versions: [] }));
    return doc;
  }
}
