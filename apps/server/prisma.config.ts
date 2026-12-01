import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

const envFile = new URL("../../.env", import.meta.url).pathname;
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` needs no database, so a missing URL is only an error when migrating.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
