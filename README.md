# Patchwork

A real-time collaborative Markdown and code editor. Several people can edit the same document at
once, or offline, and their changes always merge to the same text.

The merging is done by a sequence CRDT written from scratch in TypeScript. There is no Yjs,
Automerge, operational transform library or hosted sync service.

**Together**

- Live editing with colored cursors and avatars. Click an avatar to follow that person.
- See who wrote what, and send emoji reactions
- Full offline editing, including reloading the page without a network
- Undo and redo that affect only your own changes
- Saved versions that you can compare and restore, and a replay of the whole history

**Writing**

- Markdown preview with math (`$$`), callouts, and tasks you can check off. It scrolls with the
  editor.
- Formatting toolbar, `/` commands, `:emoji:`, find and replace, outline, and focus mode
- Syntax highlighting for 14 languages
- Command palette (`Ctrl+K` or `⌘K`), light and dark themes
- Open, download, print, or export files as web pages

## Run it

You need Node 22.12 or newer, and Docker (or any Postgres).

```sh
npm install
cp .env.example .env
docker compose up -d --wait
npm run db:generate
npm run db:migrate
npm run dev
```

Open http://localhost:3000, create a document, and open its link in a second window. Press **Work
offline** in one of them, edit both, then go back online.

Settings live in one `.env` file at the root, which the server and the web app both read:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection. The example matches `docker-compose.yml`. |
| `WS_PORT` | Port of the sync server, 4000 by default. |
| `NEXT_PUBLIC_WS_URL` | Address browsers use for the sync server, such as `wss://sync.example.com`. If empty, `WS_PORT` on the host that served the page. Built into the web app, so rebuild after changing it. |
| `ALLOWED_ORIGINS` | Optional. Comma-separated origins that may connect. |

For production, run `npm run build`, then `npm run start -w @patchwork/web` and
`npm run start -w @patchwork/server`.

To try it without Postgres, leave out the `.env` and Docker steps. `db:generate` is still needed.
Documents are then kept in memory and lost when the server restarts.

## How it works

```mermaid
flowchart LR
  subgraph browser["Browser (one per person)"]
    ui["Next.js app<br/>CodeMirror and preview"]
    session["Session<br/>CRDT, undo, outbox"]
    idb[("IndexedDB<br/>offline copy and outbox")]
    ui <-->|edits, patches| session
    session <--> idb
  end
  subgraph server["Sync server (ws)"]
    room["Room per document<br/>CRDT replica"]
    others["Cursors and reactions<br/>in memory only"]
  end
  subgraph postgres["PostgreSQL (Prisma)"]
    log[("Op<br/>append-only log")]
    snap[("Snapshot<br/>saved versions")]
  end
  session <-->|"operations, version vectors"| room
  session <-.->|presence| others
  room -->|store, then broadcast| log
  log -->|missed operations| room
  room <-->|checkpoint, load| snap
```

```
packages/crdt   Sequence CRDT, undo, diff. Pure TypeScript, no dependencies.
packages/sync   Wire protocol and the client session: outbox, reconnecting, cursors.
apps/server     WebSocket rooms, op log and snapshots (ws, Prisma, Postgres).
apps/web        Next.js app. CodeMirror displays the text, IndexedDB holds the offline copy.
```

### The CRDT

The document is a Replicated Growable Array. Every character has an id, `[Lamport timestamp,
client id]`, and an insert says "put this character after that one". When two people insert at the
same place, the larger id goes first. Deleting leaves a tombstone, so a concurrent insert that
refers to the deleted character still has a place to go.

Each operation also has a per-client sequence number without gaps. This gives three things:

- Duplicates are recognised and ignored.
- An operation that arrives before one it depends on waits for it.
- A version vector, the highest number seen from each client, describes exactly what a replica has.

Elements are code points rather than UTF-16 units, so concurrent edits cannot split an emoji.

### Syncing

1. An edit is applied locally at once and written to an outbox in IndexedDB.
2. When online, it goes to the server, which **stores it in Postgres first** and then sends it to
   the other clients and confirms it. Only then does it leave the outbox.
3. On connecting, a client sends its version vector. The server replies with the operations it
   missed, and with its own vector, which tells the client what to send.

If a database write fails, the server disconnects the room and reloads it from Postgres. Clients
still hold everything unconfirmed and send it again.

Cursors are sent as character ids, so they stay in place while the text around them changes. They
are never stored, and neither are reactions.

### Storage

`Op` is an append-only log. `Snapshot` holds a checkpoint of the document every 500 or so
operations, when the last person leaves, and when someone saves a version. Opening a document loads
the newest snapshot and the operations after it.

### Undo

Undo creates new operations that reverse your last change, so other people's edits are untouched.
Bringing back deleted text inserts copies under new ids, and older undo steps are redirected to
those copies.

## Tests

```sh
npm test            # CRDT property tests, and real clients against a real server
npm run test:e2e    # browser tests against the production build (run `npm run build` first)
npm run typecheck   # or npx tsc --noEmit
```

The [property tests](packages/crdt/test/convergence.test.ts) generate random concurrent edits on
four simulated clients, deliver them to each in a different random order, and check that every
client ends up with the same text and the same internal state. The
[undo tests](packages/crdt/test/undo.test.ts) do the same with everyone undoing and redoing too.

Set `TEST_DATABASE_URL` to run the server tests against Postgres as well as memory. The browser
tests need `npx playwright install chromium` once.

## Limits

- **There are no accounts.** Anyone with a document's link can read and edit it. Ids are random and
  not listed anywhere. Set `ALLOWED_ORIGINS` when deploying.
- Each document must be handled by a single server process. Running several would need sticky
  routing by document id.
- Tombstones and the log are never cleaned up, so storage grows with the number of edits.
- If two people delete the same text at the same time and both undo, it comes back twice.
- History replay is limited to documents with at most 30,000 operations.
- "Who wrote what" shows names only for people who are here now. Ids belong to a browser session, so
  your own text from an earlier visit counts as someone else's.
- Undo history lasts until the page is closed.
