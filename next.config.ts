import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./assets/fonts/*.ttf"],
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
