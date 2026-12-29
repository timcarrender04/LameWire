import { Agent } from "node:https";
import Stripe from "stripe";
import { isDemoMode, validateStripeEnvironment } from "./env";

let client: Stripe | undefined;

export function getStripe(): Stripe {
  if (isDemoMode()) {
    throw new Error("Stripe is disabled in demo mode");
  }
  validateStripeEnvironment();
  const key = process.env.STRIPE_SECRET_KEY!;
  if (!client) {
    client = new Stripe(key, {
      // Stripe otherwise uses its own direct connection in proxied environments.
      httpAgent: process.env.HTTPS_PROXY || process.env.https_proxy
        ? new Agent({ keepAlive: true, proxyEnv: process.env })
        : undefined,
      apiVersion: "2026-12-16.endive",
      appInfo: { name: "LameWire", url: "https://lamewire.com" },
    });
  }
  return client;
}

export function isStripeTestMode(): boolean {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}
