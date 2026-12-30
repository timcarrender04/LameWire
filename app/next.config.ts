import type { NextConfig } from "next";
import path from "node:path";
import { loadEnvConfig } from "@next/env";

const appDir = process.cwd();
loadEnvConfig(path.resolve(appDir, ".."));

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
const devScript = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "frame-ancestors 'none'",
  `script-src 'self' 'unsafe-inline'${devScript} https://*.stripe.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.stripe.com",
  "font-src 'self'",
  `connect-src 'self' ${apiUrl} https://*.stripe.com https://*.link.com`,
  "frame-src https://*.stripe.com https://*.link.com",
].join("; ");

const nextConfig: NextConfig = {
  env: {
    API_URL: process.env.API_URL ?? apiUrl,
    NEXT_PUBLIC_API_URL: apiUrl,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
  },
  // Keep browser requests on the storefront origin, including cloud previews.
  async rewrites() {
    const backend = process.env.API_URL ?? apiUrl;
    return [
      { source: "/api/checkout", destination: backend + "/checkout" },
      { source: "/api/purchases", destination: backend + "/purchases" },
      { source: "/api/download/:sessionId", destination: backend + "/download/:sessionId" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
