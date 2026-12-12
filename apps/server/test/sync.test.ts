import { randomUUID } from "node:crypto";
import { Replay } from "@patchwork/crdt";
import { MemoryStorage, Session, type SessionStorage } from "@patchwork/sync";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import WebSocket from "ws";
import { startServer, type RunningServer } from "../src/server";
import { MemoryStore, type Store } from "../src/store";

const { TEST_DATABASE_URL } = process.env;
if (!TEST_DATABASE_URL && process.env.CI) throw new Error("CI must set TEST_DATABASE_URL");

const stores: [string, () => Promise<Store>][] = [["memory", async () => new MemoryStore()]];
if (TEST_DATABASE_URL) {
  stores.push([
    "postgres",
    async () => new (await import("../src/prisma-store")).PrismaStore(TEST_DATABASE_URL),
  ]);
}

const until = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

describe.each(stores)("sync with the %s store", (_name, createStore) => {
  let store: Store;
  let server: RunningServer;
  let docId: string;
  let sessions: Session[];

  beforeEach(async () => {
    store = await createStore();
    server = await startServer({ store });
    docId = randomUUID();
    sessions = [];
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    for (const session of sessions) session.close();
    await server.close();
  });

  async function open(name: string, storage: SessionStorage = new MemoryStorage(), online = true) {
    const url = `ws://localhost:${server.port}`;
    const session = new Session({ docId, url, storage, user: { name, color: "#336699" } });
    sessions.push(session);
    if (!online) session.setPaused(true);
    await session.open();
    if (online) await until(() => expect(session.status).toBe("online"));
    return session;
  }

  const settled = (...group: Session[]) =>
    until(() => {
      for (const s of group) {
        expect(s.status).toBe("online");
        expect(s.pending).toBe(0);
        expect(s.text).toBe(group[0].text);
      }
    });

  test("edits reach other clients", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "Hello 😀");
    await until(() => expect(b.text).toBe("Hello 😀"));
    b.edit(5, 6, ", ");
    await until(() => expect(a.text).toBe("Hello, 😀"));
    await settled(a, b);
  });

  test("two people editing offline converge when they return", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "one two three");
    await until(() => expect(b.text).toBe("one two three"));
    a.setPaused(true);
    b.setPaused(true);
    a.edit(0, 3, "ONE");
    b.edit(8, 13, "THREE");
    b.edit(0, 0, "> ");
    expect(a.pending).toBeGreaterThan(0);
    a.setPaused(false);
    b.setPaused(false);
    await settled(a, b);
    expect(a.text).toBe("> ONE two THREE");
  });

  test("a returning client is sent only the ops it missed", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "seen");
    await until(() => expect(b.text).toBe("seen"));
    b.setPaused(true);
    a.edit(4, 4, "!!");
    await until(() => expect(a.pending).toBe(0));
    const missing = vi.spyOn(store, "missing");
    b.setPaused(false);
    await until(() => expect(b.text).toBe("seen!!"));
    expect(await missing.mock.results[0].value).toHaveLength(2);
  });

  test("offline work survives closing the page", async () => {
    const storage = new MemoryStorage();
    const before = await open("Ana", storage, false);
    before.edit(0, 0, "written on a plane");
    before.close();

    const after = await open("Ana", storage);
    expect(after.text).toBe("written on a plane");
    const other = await open("Bo");
    await settled(after, other);
    expect(other.text).toBe("written on a plane");
    expect((await storage.load(docId)).outbox).toHaveLength(0);
  });

  test("a session reports work that is not stored anywhere yet", async () => {
    const storage = new MemoryStorage();
    const a = await open("Ana", storage, false);
    a.edit(0, 0, "a");
    expect(a.wouldLoseWork).toBe(true);
    await until(() => expect(a.wouldLoseWork).toBe(false));

    vi.spyOn(storage, "addToOutbox").mockRejectedValue(new Error("quota exceeded"));
    a.edit(1, 1, "b");
    await until(() => expect(a.storageError).toBe("quota exceeded"));
    expect(a.wouldLoseWork).toBe(true);
    a.setPaused(false);
    await until(() => expect(a.pending).toBe(0));
    expect(a.wouldLoseWork).toBe(false);
  });

  test("text typed before the first sync is kept", async () => {
    const a = await open("Ana");
    a.edit(0, 0, "server text");
    await until(() => expect(a.pending).toBe(0));
    const b = await open("Bo", new MemoryStorage(), false);
    b.edit(0, 0, "draft ");
    b.setPaused(false);
    await settled(a, b);
    expect(["draft server text", "server textdraft "]).toContain(a.text);
  });

  test("a document reloads after everyone has left", async () => {
    const a = await open("Ana");
    a.edit(0, 0, "x".repeat(1200));
    a.edit(10, 20, "");
    await until(() => expect(a.pending).toBe(0));
    a.close();
    await until(async () => {
      const b = await open("Bo");
      expect(b.text).toBe("x".repeat(1190));
      b.close();
    });
  });

  test("a failed write loses nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "safe ");
    await settled(a, b);
    vi.spyOn(store, "append").mockRejectedValueOnce(new Error("disk full"));
    a.edit(5, 5, "and sound");
    await until(() => expect(a.status).toBe("offline"));
    expect(b.text).toBe("safe ");
    await settled(a, b);
    expect(b.text).toBe("safe and sound");
  });

  test("undo affects only the local user", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "mine");
    await until(() => expect(b.text).toBe("mine"));
    b.edit(4, 4, " yours");
    await until(() => expect(a.text).toBe("mine yours"));
    a.undo();
    await until(() => expect(b.text).toBe(" yours"));
    a.redo();
    await until(() => expect(b.text).toBe("mine yours"));
  });

  test("versions can be saved, read and restored", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "# Title\nfirst");
    a.saveVersion("Draft");
    await until(() => expect(b.versions[0]?.name).toBe("Draft"));
    expect(b.versions[0]).toMatchObject({ kind: "manual", author: "Ana" });
    await until(() => expect(b.text).toBe("# Title\nfirst"));
    b.edit(8, 13, "second\nthird");
    const text = await b.getVersion(b.versions[0].id);
    expect(text).toBe("# Title\nfirst");
    b.restore(text!);
    await settled(a, b);
    expect(a.text).toBe("# Title\nfirst");
    b.undo();
    await until(() => expect(a.text).toBe("# Title\nsecond\nthird"));
  });

  test("cursors are shared, move with the text, and disappear", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "hello");
    a.setSelection({ anchor: 1, head: 5 });
    await until(() => {
      expect(b.peerSelections()).toMatchObject([{ peer: { name: "Ana" }, anchor: 1, head: 5 }]);
    });
    b.edit(0, 0, ">> ");
    expect(b.peerSelections()).toMatchObject([{ anchor: 4, head: 8 }]);
    a.close();
    await until(() => expect(b.peers.size).toBe(0));
  });

  test("cursors are never stored", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "hello");
    await settled(a, b);
    const writes = [vi.spyOn(store, "append"), vi.spyOn(store, "snapshot")];
    a.setSelection({ anchor: 1, head: 5 });
    await until(() => expect(b.peerSelections()).toMatchObject([{ anchor: 1, head: 5 }]));
    for (const write of writes) expect(write).not.toHaveBeenCalled();
  });

  test("the full history can be replayed", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    a.edit(0, 0, "abc");
    await settled(a, b);
    b.edit(1, 2, "");
    await settled(a, b);
    const replay = new Replay((await a.getLog())!);
    expect([0, 2, 3, 4].map((n) => replay.textAt(n))).toEqual(["", "ab", "abc", "ac"]);
    expect(await store.log(docId, 3)).toBeNull();
  });

  test("reactions reach the other people", async () => {
    const [a, b] = [await open("Ana"), await open("Bo")];
    await until(() => expect(b.peers.size).toBe(1));
    const seen: string[] = [];
    b.on("reaction", (emoji, from) => seen.push(`${from.name} ${emoji}`));
    a.react("🎉");
    await until(() => expect(seen).toEqual(["Ana 🎉"]));
  });

  test("random edits and disconnections still converge", async () => {
    const group = [await open("Ana"), await open("Bo"), await open("Cy")];
    for (let i = 0; i < 150; i++) {
      const s = group[Math.floor(Math.random() * group.length)];
      const roll = Math.random();
      if (roll < 0.1) s.setPaused(!s.paused);
      else if (roll < 0.15) s.undo();
      else {
        const from = Math.floor(Math.random() * (s.text.length + 1));
        const to = Math.min(s.text.length, from + Math.floor(Math.random() * 4));
        s.edit(from, to, ["ab", "😀", "\n", "xyz"][i % 4]);
      }
      if (i % 5 === 0) await new Promise((r) => setTimeout(r, 10));
    }
    for (const s of group) s.setPaused(false);
    await settled(...group);
    const late = await open("Di");
    expect(late.text).toBe(group[0].text);
  });
});

describe("untrusted input", () => {
  let server: RunningServer;
  beforeEach(async () => void (server = await startServer({ store: new MemoryStore() })));
  afterEach(() => server.close());

  const hello = {
    type: "hello",
    docId: "d",
    clientId: "c",
    user: { name: "x", color: "#000000" },
    vector: {},
  };
  const op = { type: "ins", client: "c", seq: 1, ts: 1, after: null, char: "a" };

  test.each([
    ["invalid JSON", ["{"]],
    ["ops before hello", [JSON.stringify({ type: "ops", ops: [op] })]],
    ["text as a reaction", [JSON.stringify(hello), JSON.stringify({ type: "react", emoji: "buy now" })]],
    ["a bad document id", [JSON.stringify({ ...hello, docId: "../x" })]],
    ["a CSS payload as a color", [JSON.stringify({ ...hello, user: { name: "x", color: "red;x" } })]],
    ...[
      ["more than one character", { char: "ab" }],
      ["a NUL character", { char: "\0" }],
      ["a reference to the future", { after: [5, "z"] }],
      ["an oversized counter", { ts: 2 ** 40 }],
    ].map(([label, change]): [string, string[]] => [
      `an op with ${label}`,
      [JSON.stringify(hello), JSON.stringify({ type: "ops", ops: [{ ...op, ...(change as object) }] })],
    ]),
  ])("rejects %s", async (_label, messages) => {
    const socket = new WebSocket(`ws://localhost:${server.port}`);
    socket.on("open", () => messages.forEach((m) => socket.send(m)));
    expect(await new Promise((resolve) => socket.on("close", resolve))).toBe(1008);
  });

  test("rejects origins that are not on the list", async () => {
    const strict = await startServer({ store: new MemoryStore(), allowedOrigins: ["https://ok.dev"] });
    const connect = (origin: string) =>
      new Promise((resolve) => {
        const socket = new WebSocket(`ws://localhost:${strict.port}`, { origin });
        socket.on("open", () => resolve("open"));
        socket.on("error", () => resolve("refused"));
      });
    expect(await connect("https://evil.dev")).toBe("refused");
    expect(await connect("https://ok.dev")).toBe("open");
    await strict.close();
  });
});
