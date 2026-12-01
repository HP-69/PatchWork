import type { DocState, Op } from "@patchwork/crdt";
import type { SessionStorage } from "@patchwork/sync";

const request = <T,>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const open = indexedDB.open("patchwork", 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("docs");
      open.result.createObjectStore("outbox");
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return database;
}

async function write(store: string, run: (store: IDBObjectStore) => void): Promise<void> {
  const tx = (await openDatabase()).transaction(store, "readwrite");
  run(tx.objectStore(store));
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * The outbox has one record per op, keyed by document, client and sequence number. Tabs that
 * share a document can therefore add and confirm ops without overwriting each other.
 */
export const idbStorage: SessionStorage = {
  async load(docId) {
    const tx = (await openDatabase()).transaction(["docs", "outbox"]);
    const range = IDBKeyRange.bound([docId], [docId, []]); // arrays sort after strings
    const [state, outbox] = await Promise.all([
      request<DocState | undefined>(tx.objectStore("docs").get(docId)),
      request<Op[]>(tx.objectStore("outbox").getAll(range)),
    ]);
    return { state: state ?? null, outbox };
  },
  saveState: (docId, state) => write("docs", (store) => store.put(state, docId)),
  addToOutbox: (docId, ops) =>
    write("outbox", (store) => {
      for (const op of ops) store.put(op, [docId, op.client, op.seq]);
    }),
  removeFromOutbox: (docId, ops) =>
    write("outbox", (store) => {
      for (const op of ops) store.delete([docId, op.client, op.seq]);
    }),
};
