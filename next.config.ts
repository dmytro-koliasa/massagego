import type { NextConfig } from "next";
import {
  REMOTE_IMAGE_HOSTS,
  buildSecurityHeaders,
} from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Playwright hits 127.0.0.1; without this, Next 16 blocks dev assets/HMR.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // URLs, server-function arguments and browser logs can contain tokens or PII.
  logging: { incomingRequests: false, serverFunctions: false, browserToTerminal: false },
  serverExternalPackages: ["geo-tz", "resend"],
  // Development only. The defaults dispose idle routes quickly, and rebuilding
  // them during the E2E run reloads pages and interrupts navigations in CI.
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 100,
  },
  images: {
    remotePatterns: REMOTE_IMAGE_HOSTS.map((hostname) => ({
      protocol: "https",
      hostname,
    })),
  },
  // Pages, portals and API alike (#224).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isDev: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
};

export default nextConfig;
