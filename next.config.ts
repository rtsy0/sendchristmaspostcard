import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/*": ["./assets/fonts/*.ttf"],
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
