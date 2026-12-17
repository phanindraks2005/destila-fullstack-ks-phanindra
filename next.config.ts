import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // No AGENTS.md written into the repo by the dev server (D-040): neither the agent rules
  // nor the upgrade reminders.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // No floating dev badge over the screens (it showed in review screenshots).
  devIndicators: false,
  // PGlite (the no-Docker fallback database) ships WASM files; load it from node_modules.
  serverExternalPackages: ["@electric-sql/pglite"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
