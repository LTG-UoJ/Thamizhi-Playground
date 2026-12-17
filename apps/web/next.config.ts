import type { NextConfig } from "next";

const CATEGORY_BASE =
  process.env.CEYNEWS_CATEGORY_API_URL ?? "http://10.10.10.92:8766";
const HEADLINE_BASE =
  process.env.CEYNEWS_HEADLINE_API_URL ?? "http://10.10.10.92:8767";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/playground";

const nextConfig: NextConfig = {
  devIndicators: false,
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  output: "standalone",
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: "http://127.0.0.1:8002/api/v1/:path*" },
      { source: "/health/:path*", destination: "http://127.0.0.1:8002/health/:path*" },
      {
        source: "/api/ceynews/classify",
        destination: `${CATEGORY_BASE}/classify`,
      },
      {
        source: "/api/ceynews/generate-headline",
        destination: `${HEADLINE_BASE}/generate-headline`,
      },
    ];
  },
};

export default nextConfig;

