import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3'],
    allowedDevOrigins: ['192.168.169.2'],
};

export default nextConfig;
