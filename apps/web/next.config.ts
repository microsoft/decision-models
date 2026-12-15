import type { NextConfig } from "next";
import { resolve } from "node:path";

const config: NextConfig = {
  turbopack: { root: resolve(import.meta.dirname, "../..") },
  outputFileTracingRoot: resolve(import.meta.dirname, "../.."),
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/tdd/:slug/:lane/app/:path*",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Content-Security-Policy", value: "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; frame-ancestors 'self'; form-action 'none'" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
};

export default config;
