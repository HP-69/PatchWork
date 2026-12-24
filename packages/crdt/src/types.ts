/** Identity of one character: Lamport timestamp, with the client id as tie-breaker. */
export type Id = readonly [ts: number, client: string];

interface OpBase {
  /** Client that created the operation. */
  client: string;
  /** Per-client counter with no gaps (1, 2, 3, …). Version vectors are built from it. */
  seq: number;
  /** Lamport timestamp. For an insert, `[ts, client]` is also the new character's id. */
  ts: number;
}

/** Insert one code point directly after `after` (`null` means the start of the document). */
export interface InsertOp extends OpBase {
  type: "ins";
  after: Id | null;
  char: string;
}

/** Tombstone the character `target`. */
export interface DeleteOp extends OpBase {
  type: "del";
  target: Id;
}

export type Op = InsertOp | DeleteOp;

/** Highest contiguous `seq` integrated from each client. */
export type VersionVector = Record<string, number>;

/** A change to the visible text, in UTF-16 offsets. Lists of patches apply in order. */
export interface Patch {
  index: number;
  remove: number;
  insert: string;
}

/**
 * Compact serialised document. A run is `[client index, first ts, content]`, where content is
 * the visible text, or a count for a stretch of tombstones.
 */
export interface DocState {
  v: 1;
  clock: number;
  vector: VersionVector;
  clients: string[];
  runs: [client: number, ts: number, content: string | number][];
}

export const idKey = (id: Id): string => `${id[0]}@${id[1]}`;

/** Total order on ids. Every replica must agree on it, so compare code units, never locale. */
export function compareIds(a: Id, b: Id): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
}
