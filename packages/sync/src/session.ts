import {
  diffToPatches,
  TextDoc,
  UndoManager,
  type AuthorRange,
  type LocalChange,
  type Op,
  type Patch,
  type VersionVector,
} from "@patchwork/crdt";
import {
  MAX_OPS_PER_MESSAGE,
  randomId,
  type ClientMessage,
  type Peer,
  type ServerMessage,
  type User,
  type VersionInfo,
} from "./protocol";
import type { SessionStorage } from "./storage";

export type Status = "loading" | "connecting" | "online" | "offline";

export interface SessionOptions {
  docId: string;
  url: string;
  user: User;
  storage: SessionStorage;
  /** Must be new for every session. Two live sessions sharing an id would corrupt the document. */
  clientId?: string;
}

export interface SessionEvents {
  /** The text changed for a reason other than `edit`. */
  patches: (patches: Patch[], cause: "remote" | "undo") => void;
  /** Status, peers, versions or the number of unsynced changes may have changed. */
  change: () => void;
  /** Someone, possibly the local user, sent a reaction. */
  reaction: (emoji: string, from: User) => void;
}

const SEND_DELAY_MS = 25;
const SAVE_DELAY_MS = 400;
const PRESENCE_DELAY_MS = 50;
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 15_000;

/**
 * One open document. Edits apply locally at once and go into a durable outbox, whether or not
 * there is a connection. On every connect, both sides compare version vectors and exchange only
 * what the other is missing.
 */
export class Session {
  readonly clientId: string;
  status: Status = "loading";
  /** Set while the user has chosen to work offline. */
  paused = false;
  peers = new Map<string, Peer>();
  versions: VersionInfo[] = [];
  user: User;
  /** Set if the browser refuses to store the offline copy. */
  storageError: string | null = null;

  /** Outbox writes that have started but not finished. */
  private writing = 0;
  private doc: TextDoc;
  private undoManager = new UndoManager(() => this.doc);
  private outbox: Op[] = [];
  private unsent: Op[] = [];
  private selection: { anchor: number; head: number } | null = null;
  private socket: WebSocket | null = null;
  private attempts = 0;
  private closed = false;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private listeners: { [K in keyof SessionEvents]: Set<SessionEvents[K]> } = {
    patches: new Set(),
    change: new Set(),
    reaction: new Set(),
  };
  private logRequests: ((ops: Op[] | null) => void)[] = [];
  private versionRequests = new Map<string, ((text: string | null) => void)[]>();

  constructor(private options: SessionOptions) {
    this.clientId = options.clientId ?? randomId();
    this.user = options.user;
    this.doc = new TextDoc(this.clientId);
  }

  // ---- Lifecycle

  /** Load the offline copy, then connect. The document is editable once this resolves. */
  async open(): Promise<void> {
    try {
      const { state, outbox } = await this.options.storage.load(this.options.docId);
      if (this.closed) return;
      if (state) this.doc = TextDoc.fromState(this.clientId, state);
      this.outbox = outbox.sort((a, b) => a.ts - b.ts || a.seq - b.seq);
      this.doc.apply(this.outbox);
    } catch (error) {
      this.reportStorageError(error);
    }
    if (!this.closed) this.connect();
  }

  close(): void {
    this.closed = true;
    if (this.timers.has("save")) this.saveNow();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.dropSocket();
  }

  /** Work offline on purpose, or go back online. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.dropSocket();
      this.setStatus("offline");
    } else {
      this.reconnectNow();
    }
  }

  /** Try again right away, for example when the browser reports that the network is back. */
  reconnectNow(): void {
    if (this.paused || this.closed || this.socket || this.status === "loading") return;
    this.attempts = 0;
    this.connect();
  }

  on<K extends keyof SessionEvents>(event: K, listener: SessionEvents[K]): () => void {
    this.listeners[event].add(listener);
    return () => void this.listeners[event].delete(listener);
  }

  // ---- Document

  get text(): string {
    return this.doc.toString();
  }

  /** Number of changes the server has not confirmed yet. */
  get pending(): number {
    return this.outbox.length;
  }

  /** True while closing the page would lose changes, because they are stored nowhere else yet. */
  get wouldLoseWork(): boolean {
    return this.pending > 0 && (this.writing > 0 || this.storageError !== null);
  }

  authors(): AuthorRange[] {
    return this.doc.authors();
  }

  get canUndo(): boolean {
    return this.undoManager.canUndo;
  }

  get canRedo(): boolean {
    return this.undoManager.canRedo;
  }

  edit(from: number, to: number, text: string): void {
    const change = this.doc.replace(from, to, text);
    this.undoManager.record(change);
    this.commit(change.ops);
  }

  undo(): void {
    this.publish(this.undoManager.undo());
  }

  redo(): void {
    this.publish(this.undoManager.redo());
  }

  /** Bring back an earlier text as ordinary edits, so it merges with others and can be undone. */
  restore(text: string): void {
    const inserted = [];
    const deleted = [];
    const change: LocalChange = { ops: [], patches: [] };
    for (const patch of diffToPatches(this.text, text)) {
      const step = this.doc.replace(patch.index, patch.index + patch.remove, patch.insert);
      change.ops.push(...step.ops);
      change.patches.push(...step.patches);
      inserted.push(...step.inserted);
      deleted.push(...step.deleted);
    }
    this.undoManager.breakGroup();
    this.undoManager.record({ inserted, deleted });
    this.undoManager.breakGroup();
    this.publish(change);
  }

  private publish(change: LocalChange | null): void {
    if (!change?.ops.length) return;
    this.emit("patches", change.patches, "undo");
    this.commit(change.ops);
  }

  private commit(ops: Op[]): void {
    if (!ops.length) return;
    for (const op of ops) {
      this.outbox.push(op);
      this.unsent.push(op);
    }
    this.writing++;
    this.options.storage
      .addToOutbox(this.options.docId, ops)
      .catch((error) => this.reportStorageError(error))
      .finally(() => this.writing--);
    this.later("save", SAVE_DELAY_MS, () => this.saveNow());
    this.later("send", SEND_DELAY_MS, () => this.sendOps());
    this.emit("change");
  }

  // ---- Presence

  setUser(user: User): void {
    this.user = user;
    this.schedulePresence();
    this.emit("change");
  }

  setSelection(selection: { anchor: number; head: number } | null): void {
    this.selection = selection;
    this.schedulePresence();
  }

  /** Show an emoji to everyone here for a moment. It is not stored. */
  react(emoji: string): void {
    this.send({ type: "react", emoji });
    this.emit("reaction", emoji, this.user);
  }

  /** Where each peer's cursor is in the current text. */
  peerSelections(): { peer: Peer; anchor: number; head: number }[] {
    const found = [];
    for (const peer of this.peers.values()) {
      if (!peer.selection) continue;
      const anchor = this.doc.resolveAnchor(peer.selection.anchor);
      const head = this.doc.resolveAnchor(peer.selection.head);
      if (anchor !== null && head !== null) found.push({ peer, anchor, head });
    }
    return found;
  }

  private schedulePresence(): void {
    this.later("presence", PRESENCE_DELAY_MS, () => {
      // Send pending text first, so peers can resolve the characters the cursor refers to.
      this.sendOps();
      const s = this.selection;
      this.send({
        type: "presence",
        user: this.user,
        selection: s && { anchor: this.doc.anchorAt(s.anchor), head: this.doc.anchorAt(s.head) },
      });
    });
  }

  // ---- Versions

  requestVersions(): void {
    this.send({ type: "listVersions" });
  }

  saveVersion(name: string): void {
    this.sendOps();
    this.send({ type: "saveVersion", name });
  }

  /** Text of a saved version, or `null` if it is not available. */
  getVersion(id: string): Promise<string | null> {
    if (this.status !== "online") return Promise.resolve(null);
    return new Promise((resolve) => {
      const waiting = this.versionRequests.get(id);
      if (waiting) return void waiting.push(resolve);
      this.versionRequests.set(id, [resolve]);
      this.send({ type: "getVersion", id });
    });
  }

  /** The document's full history, or `null` if it is unavailable or too long. */
  getLog(): Promise<Op[] | null> {
    if (this.status !== "online") return Promise.resolve(null);
    return new Promise((resolve) => {
      this.logRequests.push(resolve);
      if (this.logRequests.length === 1) this.send({ type: "getLog" });
    });
  }

  // ---- Connection

  private connect(): void {
    if (this.closed) return;
    if (this.paused) return this.setStatus("offline");
    clearTimeout(this.timers.get("retry"));
    this.timers.delete("retry");
    this.setStatus("connecting");
    const socket = new WebSocket(this.options.url);
    this.socket = socket;
    socket.onopen = () => {
      this.send({
        type: "hello",
        docId: this.options.docId,
        clientId: this.clientId,
        user: this.user,
        vector: this.doc.vector,
      });
    };
    socket.onmessage = (event) => {
      if (this.socket === socket) this.receive(JSON.parse(event.data as string) as ServerMessage);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.connectionLost();
    };
  }

  /** Give up on the current connection and schedule a retry with exponential backoff. */
  connectionLost(): void {
    if (!this.socket) return;
    this.dropSocket();
    this.setStatus("offline");
    const delay = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** this.attempts++);
    this.later("retry", delay * (0.5 + Math.random() / 2), () => this.connect());
  }

  private dropSocket(): void {
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.peers.clear();
    for (const waiting of this.versionRequests.values()) for (const resolve of waiting) resolve(null);
    this.versionRequests.clear();
    for (const resolve of this.logRequests.splice(0)) resolve(null);
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case "welcome": {
        this.attempts = 0;
        if (message.state) this.adopt(message.state);
        else this.applyRemote(message.ops);
        this.acknowledge(message.vector);
        // Whatever the server still lacks is exactly what is left in the outbox.
        this.unsent = [...this.outbox];
        this.peers = new Map(message.peers.map((peer) => [peer.clientId, peer]));
        this.setStatus("online");
        this.sendOps();
        this.schedulePresence();
        this.requestVersions();
        break;
      }
      case "ops":
        this.applyRemote(message.ops);
        this.emit("change");
        break;
      case "ack":
        this.acknowledge(message.vector);
        this.emit("change");
        break;
      case "peer":
        this.peers.set(message.peer.clientId, message.peer);
        this.emit("change");
        break;
      case "leave":
        this.peers.delete(message.clientId);
        this.emit("change");
        break;
      case "reaction": {
        const peer = this.peers.get(message.clientId);
        if (peer) this.emit("reaction", message.emoji, peer);
        break;
      }
      case "versions":
        this.versions = message.versions;
        this.emit("change");
        break;
      case "version":
        for (const resolve of this.versionRequests.get(message.id) ?? []) resolve(message.text);
        this.versionRequests.delete(message.id);
        break;
      case "log":
        for (const resolve of this.logRequests.splice(0)) resolve(message.ops);
        break;
    }
  }

  private applyRemote(ops: Op[]): void {
    const { patches, ops: integrated } = this.doc.apply(ops);
    if (patches.length) this.emit("patches", patches, "remote");
    if (integrated.length) this.later("save", SAVE_DELAY_MS, () => this.saveNow());
  }

  /** First visit: take the server's document, then replay anything typed while connecting. */
  private adopt(state: Parameters<typeof TextDoc.fromState>[1]): void {
    const before = this.text;
    this.doc = TextDoc.fromState(this.clientId, state);
    this.doc.apply(this.outbox);
    const patches = diffToPatches(before, this.text);
    if (patches.length) this.emit("patches", patches, "remote");
    this.later("save", SAVE_DELAY_MS, () => this.saveNow());
  }

  private acknowledge(vector: VersionVector): void {
    const stored = (op: Op) => op.seq <= (vector[op.client] ?? 0);
    const done = this.outbox.filter(stored);
    if (!done.length) return;
    this.outbox = this.outbox.filter((op) => !stored(op));
    this.options.storage
      .removeFromOutbox(this.options.docId, done)
      .catch((error) => this.reportStorageError(error));
  }

  private sendOps(): void {
    if (this.status !== "online") return;
    while (this.unsent.length) {
      this.send({ type: "ops", ops: this.unsent.splice(0, MAX_OPS_PER_MESSAGE) });
    }
  }

  private send(message: ClientMessage): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    if (message.type !== "hello" && this.status !== "online") return;
    this.socket.send(JSON.stringify(message));
  }

  // ---- Helpers

  /** Run `fn` once after `ms`, however often this is called meanwhile. */
  private later(name: string, ms: number, fn: () => void): void {
    if (this.closed || this.timers.has(name)) return;
    this.timers.set(
      name,
      setTimeout(() => {
        this.timers.delete(name);
        fn();
      }, ms),
    );
  }

  private saveNow(): void {
    this.options.storage
      .saveState(this.options.docId, this.doc.toState())
      .catch((error) => this.reportStorageError(error));
  }

  private reportStorageError(error: unknown): void {
    this.storageError = error instanceof Error ? error.message : String(error);
    this.emit("change");
  }

  private setStatus(status: Status): void {
    this.status = status;
    this.emit("change");
  }

  private emit<K extends keyof SessionEvents>(event: K, ...args: Parameters<SessionEvents[K]>): void {
    for (const listener of this.listeners[event]) (listener as (...a: typeof args) => void)(...args);
  }
}
