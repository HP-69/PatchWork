import { TextDoc, type Op, type VersionVector } from "@patchwork/crdt";
import { MAX_LOG_OPS, type Peer, type ServerMessage, type User } from "@patchwork/sync";
import type { WebSocket } from "ws";
import type { Store } from "./store";

export interface Member {
  socket: WebSocket;
  peer: Peer;
  /** False until `welcome` is sent. Until then the member must not receive broadcasts. */
  ready: boolean;
}

const CHECKPOINT_EVERY = 500;
/** Ops waiting for one that never came. More than this means a broken or hostile client. */
const MAX_WAITING = 10_000;

/**
 * One open document. Work that touches the text or the database runs through a queue, one task
 * at a time, so a joining client can never miss an op between its catch-up and the broadcasts.
 */
export class Room {
  private members = new Set<Member>();
  private doc = new TextDoc("server");
  private queue: Promise<void>;
  private sinceCheckpoint = 0;
  private failed = false;

  constructor(
    private docId: string,
    private store: Store,
    private onEmpty: () => void,
  ) {
    this.queue = this.load().catch((error) => this.fail(error));
  }

  private async load() {
    const { state, ops } = await this.store.load(this.docId);
    if (state) this.doc = TextDoc.fromState("server", state);
    this.doc.apply(ops);
    this.sinceCheckpoint = ops.length;
  }

  join(member: Member, vector: VersionVector): void {
    this.members.add(member);
    this.enqueue(async () => {
      if (!this.members.has(member)) return;
      const isNew = Object.keys(vector).length === 0;
      send(member, {
        type: "welcome",
        vector: this.doc.vector,
        state: isNew ? this.doc.toState() : null,
        ops: isNew ? [] : await this.store.missing(this.docId, vector),
        peers: [...this.members]
          .filter((m) => m.ready && m.peer.clientId !== member.peer.clientId)
          .map((m) => m.peer),
      });
      member.ready = true;
      this.broadcast({ type: "peer", peer: member.peer }, member);
    });
  }

  leave(member: Member): void {
    if (!this.members.delete(member)) return;
    // After a dropped connection, the client may be back before its old socket times out.
    const { clientId } = member.peer;
    if (![...this.members].some((m) => m.peer.clientId === clientId)) {
      this.broadcast({ type: "leave", clientId });
    }
    if (this.members.size) return;
    this.enqueue(async () => {
      if (this.members.size) return;
      if (this.sinceCheckpoint) await this.checkpoint("auto", null, null);
      // Someone may have joined while the checkpoint was being written.
      if (!this.members.size) this.onEmpty();
    });
  }

  receive(member: Member, ops: Op[]): void {
    this.enqueue(async () => {
      const { ops: fresh } = this.doc.apply(ops);
      if (this.doc.waitingCount > MAX_WAITING) throw new Error("Too many ops without their history");
      if (fresh.length) {
        // Store first, then tell anyone: peers never hold an op that a crash could lose.
        await this.store.append(this.docId, fresh);
        this.broadcast({ type: "ops", ops: fresh }, member);
        this.sinceCheckpoint += fresh.length;
      }
      send(member, { type: "ack", vector: this.doc.vector });
      if (this.sinceCheckpoint >= CHECKPOINT_EVERY) {
        await this.checkpoint("auto", null, null);
        await this.sendVersions();
      }
    });
  }

  /** Cursors skip the database, but still queue so they cannot overtake the text they point at. */
  setPresence(member: Member, user: User, selection: Peer["selection"]): void {
    member.peer = { ...member.peer, name: user.name, color: user.color, selection };
    this.enqueue(async () => this.broadcast({ type: "peer", peer: member.peer }, member));
  }

  react(member: Member, emoji: string): void {
    if (!member.ready) return;
    this.broadcast({ type: "reaction", clientId: member.peer.clientId, emoji }, member);
  }

  saveVersion(member: Member, name: string): void {
    this.enqueue(async () => {
      if (!Object.keys(this.doc.vector).length) return; // nothing has ever been written
      await this.checkpoint("manual", name.trim() || null, member.peer.name);
      await this.sendVersions();
    });
  }

  listVersions(member: Member): void {
    this.enqueue(() => this.sendVersions(member));
  }

  getVersion(member: Member, id: string): void {
    this.enqueue(async () => {
      send(member, { type: "version", id, text: await this.store.versionText(this.docId, id) });
    });
  }

  sendLog(member: Member): void {
    this.enqueue(async () => {
      send(member, { type: "log", ops: await this.store.log(this.docId, MAX_LOG_OPS) });
    });
  }

  /** Resolves when all work queued so far has finished. */
  idle(): Promise<void> {
    return this.queue;
  }

  private async sendVersions(to?: Member) {
    const message = { type: "versions" as const, versions: await this.store.versions(this.docId) };
    if (to) send(to, message);
    else this.broadcast(message);
  }

  private async checkpoint(kind: "auto" | "manual", name: string | null, author: string | null) {
    const { doc } = this;
    await this.store.snapshot(this.docId, {
      kind,
      name,
      author,
      text: doc.toString(),
      state: doc.toState(),
    });
    this.sinceCheckpoint = 0;
  }

  private enqueue(task: () => Promise<void>): void {
    this.queue = this.queue
      .then(() => (this.failed ? undefined : task()))
      .catch((error) => this.fail(error));
  }

  /**
   * After a failed write, memory may be ahead of the database. Drop the room and disconnect
   * everyone. Clients keep unconfirmed ops, reconnect to a room loaded afresh, and send them again.
   */
  private fail(error: unknown): void {
    console.error(`Room ${this.docId} failed:`, error);
    this.failed = true;
    for (const { socket } of this.members) socket.close(1011, "Storage error");
    this.members.clear();
    this.onEmpty();
  }

  private broadcast(message: ServerMessage, except?: Member): void {
    const data = JSON.stringify(message);
    for (const member of this.members) {
      if (member !== except && member.ready) member.socket.send(data);
    }
  }
}

function send(member: Member, message: ServerMessage): void {
  member.socket.send(JSON.stringify(message));
}
