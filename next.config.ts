import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/market": ["./data/prices.csv"],
  },
};

export default nextConfig;
