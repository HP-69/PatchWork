import type { DocState, Id, Op, VersionVector } from "@patchwork/crdt";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient, type Op as OpRow } from "./generated/prisma/client";
import { VERSION_LIMIT, type NewSnapshot, type Store } from "./store";

type OpFields = Pick<OpRow, "client" | "seq" | "ts" | "char" | "refTs" | "refClient">;

const INSERT_BATCH = 5000;

function toRow(op: Op): OpFields {
  const ref = op.type === "ins" ? op.after : op.target;
  return {
    client: op.client,
    seq: op.seq,
    ts: op.ts,
    char: op.type === "ins" ? op.char : null,
    refTs: ref && ref[0],
    refClient: ref && ref[1],
  };
}

function fromRow({ client, seq, ts, char, refTs, refClient }: OpFields): Op {
  const ref: Id | null = refTs !== null && refClient !== null ? [refTs, refClient] : null;
  if (char !== null) return { type: "ins", client, seq, ts, after: ref, char };
  return { type: "del", client, seq, ts, target: ref! };
}

export class PrismaStore implements Store {
  private db: PrismaClient;

  constructor(connectionString: string) {
    this.db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  }

  async load(docId: string) {
    const last = await this.db.snapshot.findFirst({
      where: { documentId: docId, state: { not: Prisma.AnyNull } },
      orderBy: { id: "desc" },
    });
    const rows = await this.db.op.findMany({
      where: { documentId: docId, id: { gt: last?.lastOpId ?? 0n } },
      orderBy: { id: "asc" },
    });
    return { state: (last?.state as DocState | undefined) ?? null, ops: rows.map(fromRow) };
  }

  async append(docId: string, ops: Op[]) {
    const rows = ops.map((op) => ({ documentId: docId, ...toRow(op) }));
    await this.db.$transaction(async (tx) => {
      // The document row appears with its first edit, so merely opening a link stores nothing.
      await tx.document.createMany({ data: [{ id: docId }], skipDuplicates: true });
      for (let i = 0; i < rows.length; i += INSERT_BATCH) {
        await tx.op.createMany({ data: rows.slice(i, i + INSERT_BATCH) });
      }
    });
  }

  async missing(docId: string, vector: VersionVector) {
    const rows = await this.db.$queryRaw<OpFields[]>`
      SELECT o."client", o."seq", o."ts", o."char", o."refTs", o."refClient"
      FROM "Op" o
      LEFT JOIN jsonb_each_text(${JSON.stringify(vector)}::jsonb) AS seen(client, seq)
        ON seen.client = o."client"
      WHERE o."documentId" = ${docId} AND o."seq" > COALESCE(seen.seq::int, 0)
      ORDER BY o."id"`;
    return rows.map(fromRow);
  }

  async log(docId: string, limit: number) {
    const rows = await this.db.op.findMany({
      where: { documentId: docId },
      orderBy: { id: "asc" },
      take: limit + 1,
    });
    return rows.length > limit ? null : rows.map(fromRow);
  }

  async snapshot(docId: string, { state, ...fields }: NewSnapshot) {
    await this.db.$transaction(async (tx) => {
      const last = await tx.op.aggregate({ where: { documentId: docId }, _max: { id: true } });
      await tx.snapshot.updateMany({
        where: { documentId: docId, state: { not: Prisma.AnyNull } },
        data: { state: Prisma.DbNull },
      });
      await tx.snapshot.create({
        data: {
          ...fields,
          documentId: docId,
          state: state as unknown as Prisma.InputJsonValue,
          lastOpId: last._max.id ?? 0n,
        },
      });
    });
  }

  async versions(docId: string) {
    const rows = await this.db.snapshot.findMany({
      where: { documentId: docId },
      orderBy: { id: "desc" },
      take: VERSION_LIMIT,
      select: { id: true, kind: true, name: true, author: true, createdAt: true },
    });
    return rows.map((r) => ({ ...r, id: String(r.id), createdAt: r.createdAt.toISOString() }));
  }

  async versionText(docId: string, id: string) {
    const row = await this.db.snapshot.findFirst({
      where: { id: BigInt(id), documentId: docId },
      select: { text: true },
    });
    return row?.text ?? null;
  }

  async close() {
    await this.db.$disconnect();
  }
}
