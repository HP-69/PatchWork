import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@patchwork/crdt", "@patchwork/sync"],
  turbopack: { root: path.join(import.meta.dirname, "../..") },
};

export default config;
