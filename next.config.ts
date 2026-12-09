import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 is a native module and must not be bundled. The resume readers
  // load their own workers and data files, so they run straight from node_modules too.
  serverExternalPackages: ["better-sqlite3", "unpdf", "mammoth"],
  experimental: {
    // Resume uploads go through a server action; the default limit is 1 MB.
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
