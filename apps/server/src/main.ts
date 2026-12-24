import { PrismaStore } from "./prisma-store";
import { startServer } from "./server";
import { MemoryStore } from "./store";

const { DATABASE_URL, WS_PORT = "4000", ALLOWED_ORIGINS } = process.env;

if (!DATABASE_URL) {
  console.warn("DATABASE_URL is not set. Documents are kept in memory and lost on restart.");
}

const server = await startServer({
  store: DATABASE_URL ? new PrismaStore(DATABASE_URL) : new MemoryStore(),
  port: Number(WS_PORT),
  allowedOrigins: ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()),
});
console.log(`Patchwork sync server listening on ws://localhost:${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void server.close().then(() => process.exit(0)));
}
