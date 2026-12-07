import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    resolveAlias: {
      // Anchor's browser bundle references fs only in its NodeWallet (never used client-side).
      fs: { browser: "./lib/empty-module.ts" },
    },
  },
};

export default nextConfig;
