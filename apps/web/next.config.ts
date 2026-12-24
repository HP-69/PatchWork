import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import type { NextConfig } from "next";

const root = path.join(import.meta.dirname, "../..");

// Next.js only reads .env files next to this one, but the project keeps a single .env at its root.
// Only the two settings below are taken from it, so DATABASE_URL never enters the web app.
const envFile = path.join(root, ".env");
const shared = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
const setting = (name: string) => process.env[name] ?? shared[name] ?? "";

const config: NextConfig = {
  transpilePackages: ["@patchwork/crdt", "@patchwork/sync"],
  turbopack: { root },
  env: {
    NEXT_PUBLIC_WS_URL: setting("NEXT_PUBLIC_WS_URL"),
    // Used when there is no URL, so that changing WS_PORT alone is enough.
    NEXT_PUBLIC_WS_PORT: setting("WS_PORT") || "4000",
  },
};

export default config;
