import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["**.run.app", "localhost", "127.0.0.1"],
  experimental: {
    serverActions: {
      allowedOrigins: [
        "**.run.app",
        "**.workers.dev",
        "**.pages.dev",
        "localhost:3000",
        "127.0.0.1:3000",
      ],
    },
  },
};

export default nextConfig;
