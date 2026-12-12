import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces a self-contained Node.js application for Hostinger while keeping
  // the existing Sites/Vinext build available through `npm run build`.
  output: "standalone",
};

export default nextConfig;
