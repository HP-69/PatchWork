-- CreateEnum
CREATE TYPE "SnapshotKind" AS ENUM ('auto', 'manual');

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Op" (
    "id" BIGSERIAL NOT NULL,
    "documentId" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "ts" INTEGER NOT NULL,
    "char" TEXT,
    "refTs" INTEGER,
    "refClient" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Op_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Snapshot" (
    "id" BIGSERIAL NOT NULL,
    "documentId" TEXT NOT NULL,
    "kind" "SnapshotKind" NOT NULL,
    "name" TEXT,
    "author" TEXT,
    "text" TEXT NOT NULL,
    "state" JSONB,
    "lastOpId" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Op_documentId_id_idx" ON "Op"("documentId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Op_documentId_client_seq_key" ON "Op"("documentId", "client", "seq");

-- CreateIndex
CREATE INDEX "Snapshot_documentId_id_idx" ON "Snapshot"("documentId", "id");

-- AddForeignKey
ALTER TABLE "Op" ADD CONSTRAINT "Op_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Snapshot" ADD CONSTRAINT "Snapshot_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
