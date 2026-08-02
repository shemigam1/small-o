import type { NextConfig } from "next";

// Proxy /api/* to the Go API. The browser only ever talks to this frontend
// origin, so the deployment is IP-independent and needs no CORS. API_PROXY_TARGET
// is the API's address as seen FROM the Next server: http://localhost:8080 for
// host-dev, http://api:8080 inside docker compose (baked at build there).
const API_PROXY_TARGET =
  process.env.API_PROXY_TARGET || "http://localhost:8080";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_PROXY_TARGET}/api/:path*` },
    ];
  },
};

export default nextConfig;
