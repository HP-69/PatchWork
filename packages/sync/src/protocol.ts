import type { DocState, Id, Op, VersionVector } from "@patchwork/crdt";

export interface User {
  name: string;
  color: string;
}

/** A selection stored as character ids, so it stays correct while the text around it changes. */
export interface Selection {
  anchor: Id | null;
  head: Id | null;
}

export interface Peer extends User {
  clientId: string;
  selection: Selection | null;
}

export interface VersionInfo {
  id: string;
  kind: "auto" | "manual";
  name: string | null;
  author: string | null;
  createdAt: string;
}

export type ClientMessage =
  | { type: "hello"; docId: string; clientId: string; user: User; vector: VersionVector }
  | { type: "ops"; ops: Op[] }
  | { type: "presence"; user: User; selection: Selection | null }
  | { type: "react"; emoji: string }
  | { type: "saveVersion"; name: string }
  | { type: "listVersions" }
  | { type: "getVersion"; id: string }
  | { type: "getLog" };

export type ServerMessage =
  /** Reply to `hello`: missed ops, or the whole document for a client that has nothing yet. */
  | { type: "welcome"; vector: VersionVector; ops: Op[]; state: DocState | null; peers: Peer[] }
  | { type: "ops"; ops: Op[] }
  /** Everything up to this vector is stored in the database. */
  | { type: "ack"; vector: VersionVector }
  | { type: "peer"; peer: Peer }
  | { type: "leave"; clientId: string }
  | { type: "reaction"; clientId: string; emoji: string }
  | { type: "versions"; versions: VersionInfo[] }
  | { type: "version"; id: string; text: string | null }
  /** Every op since the document was created, or `null` if there are too many to send. */
  | { type: "log"; ops: Op[] | null };

/** A fixed list, so that nobody can put arbitrary text on other people's screens. */
export const REACTIONS = ["👍", "🎉", "❤️", "😂", "👀", "🚀"];

export const MAX_OPS_PER_MESSAGE = 2000;
export const MAX_LOG_OPS = 30_000;
export const MAX_MESSAGE_BYTES = 1024 * 1024;

const MAX_INT = 2 ** 31 - 1; // stored as Postgres integers
const CLIENT_ID = /^[A-Za-z0-9_-]{1,40}$/;
const DOC_ID = /^[A-Za-z0-9_-]{1,64}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

export const isDocId = (value: unknown): value is string =>
  typeof value === "string" && DOC_ID.test(value);

/** Random URL-safe id. Unlike `crypto.randomUUID`, this also works on plain-HTTP pages. */
export function randomId(bytes = 12): string {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (b) => b.toString(16).padStart(2, "0")).join("");
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_INT;

const isClientId = (value: unknown): value is string =>
  typeof value === "string" && CLIENT_ID.test(value) && value !== "__proto__";

const isId = (value: unknown): value is Id =>
  Array.isArray(value) && value.length === 2 && isCount(value[0]) && isClientId(value[1]);

const isUser = (value: unknown): value is User =>
  isObject(value) &&
  typeof value.name === "string" &&
  value.name.length <= 40 &&
  typeof value.color === "string" &&
  COLOR.test(value.color);

const isSelection = (value: unknown): value is Selection | null =>
  value === null ||
  (isObject(value) &&
    (value.anchor === null || isId(value.anchor)) &&
    (value.head === null || isId(value.head)));

const isVector = (value: unknown): value is VersionVector =>
  isObject(value) && Object.entries(value).every(([k, v]) => isClientId(k) && isCount(v));

/** Exactly one code point, excluding what `sanitize` replaces. */
const isChar = (value: unknown): value is string =>
  typeof value === "string" && /^[^\0\r\p{Surrogate}]$/su.test(value);

export function isOp(value: unknown): value is Op {
  if (!isObject(value)) return false;
  if (!isClientId(value.client) || !isCount(value.seq) || !isCount(value.ts)) return false;
  // An op is always newer than the character it refers to. The CRDT's ordering relies on it.
  if (value.type === "ins") {
    const { after } = value;
    return isChar(value.char) && (after === null || (isId(after) && after[0] < value.ts));
  }
  return value.type === "del" && isId(value.target) && value.target[0] < value.ts;
}

/** Parse untrusted input from a socket. Returns `null` if it is not a valid message. */
export function parseClientMessage(data: string): ClientMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(m)) return null;
  const valid = (() => {
    switch (m.type) {
      case "hello":
        return isDocId(m.docId) && isClientId(m.clientId) && isUser(m.user) && isVector(m.vector);
      case "ops":
        return Array.isArray(m.ops) && m.ops.length <= MAX_OPS_PER_MESSAGE && m.ops.every(isOp);
      case "presence":
        return isUser(m.user) && isSelection(m.selection);
      case "react":
        return REACTIONS.includes(m.emoji as string);
      case "saveVersion":
        return typeof m.name === "string" && m.name.length <= 100 && !m.name.includes("\0");
      case "listVersions":
      case "getLog":
        return true;
      case "getVersion":
        return typeof m.id === "string" && /^\d{1,18}$/.test(m.id);
      default:
        return false;
    }
  })();
  return valid ? (m as unknown as ClientMessage) : null;
}
