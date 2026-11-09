import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  devIndicators: false,
  partialPrefetching: true,
  allowedDevOrigins: ["192.168.96.94", "localhost"],
};

export default nextConfig;
