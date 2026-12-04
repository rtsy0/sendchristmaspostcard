import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/*": ["./assets/fonts/*.ttf"],
    "/mcp": ["./src/agent/ui/postcard-preview.html"],
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
