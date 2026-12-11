import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MAX_MESSAGE_BYTES, parseClientMessage } from "@patchwork/sync";
import { WebSocketServer, type WebSocket } from "ws";
import { RateLimit } from "./rate-limit";
import { Room, type Member } from "./room";
import type { Store } from "./store";

// A client normally sends at most about 60 messages a second. The burst covers 2 million
// operations written offline.
const MESSAGE_BURST = 1000;
const MESSAGES_PER_SECOND = 200;

export interface ServerOptions {
  store: Store;
  port?: number;
  /** Browser origins allowed to connect. Any origin when omitted. */
  allowedOrigins?: string[];
  heartbeatMs?: number;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const { store, port = 0, allowedOrigins, heartbeatMs = 30_000 } = options;
  const rooms = new Map<string, Room>();
  /** Rooms that still have work to finish, including ones just removed from `rooms`. */
  const active = new Set<Room>();

  const http = createServer((req, res) => {
    const ok = req.url === "/healthz";
    res.writeHead(ok ? 200 : 404, { "content-type": "text/plain" }).end(ok ? "ok" : "not found");
  });
  const wss = new WebSocketServer({
    server: http,
    maxPayload: MAX_MESSAGE_BYTES,
    verifyClient: ({ origin }: { origin?: string }) =>
      !allowedOrigins || (!!origin && allowedOrigins.includes(origin)),
  });

  function openRoom(docId: string): Room {
    let room = rooms.get(docId);
    if (!room) {
      const created: Room = new Room(docId, store, () => {
        active.delete(created);
        if (rooms.get(docId) === created) rooms.delete(docId);
      });
      room = created;
      rooms.set(docId, room);
      active.add(room);
    }
    return room;
  }

  wss.on("connection", (socket: WebSocket) => {
    let joined: { room: Room; member: Member } | null = null;
    let alive = true;

    const heartbeat = setInterval(() => {
      if (!alive) return socket.terminate();
      alive = false;
      socket.ping();
    }, heartbeatMs);
    socket.on("pong", () => (alive = true));
    socket.on("error", () => {}); // "close" always follows

    const limit = new RateLimit(MESSAGE_BURST, MESSAGES_PER_SECOND);
    socket.on("message", (data) => {
      if (!limit.take()) return socket.close(1008, "Too many messages");
      const message = parseClientMessage(data.toString());
      if (!message || (message.type === "hello") === !!joined) {
        return socket.close(1008, "Unexpected message");
      }
      if (message.type === "hello") {
        const { clientId, user, vector } = message;
        const peer = { clientId, name: user.name, color: user.color, selection: null };
        joined = { room: openRoom(message.docId), member: { socket, peer, ready: false } };
        return joined.room.join(joined.member, vector);
      }
      const { room, member } = joined!;
      switch (message.type) {
        case "ops":
          return room.receive(member, message.ops);
        case "presence":
          return room.setPresence(member, message.user, message.selection);
        case "react":
          return room.react(member, message.emoji);
        case "saveVersion":
          return room.saveVersion(member, message.name);
        case "listVersions":
          return room.listVersions(member);
        case "getVersion":
          return room.getVersion(member, message.id);
        case "getLog":
          return room.sendLog(member);
      }
    });

    socket.on("close", () => {
      clearInterval(heartbeat);
      joined?.room.leave(joined.member);
    });
  });

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(port, resolve);
  });

  return {
    port: (http.address() as AddressInfo).port,
    async close() {
      const gone = [...wss.clients].map((s) => new Promise((r) => s.once("close", r)));
      for (const socket of wss.clients) socket.terminate();
      await Promise.all(gone);
      await Promise.all([...active].map((room) => room.idle()));
      await new Promise((resolve) => http.close(resolve));
      await store.close();
    },
  };
}
