import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/*": ["./assets/fonts/*.ttf"],
    "/mcp": ["./src/agent/ui/postcard-preview.html"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
};

export default nextConfig;
