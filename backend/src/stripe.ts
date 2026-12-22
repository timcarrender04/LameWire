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
      apiVersion: "2026-11-18.endive",
      appInfo: { name: "LameWire", url: "https://lamewire.com" },
    });
  }
  return client;
}

export function isStripeTestMode(): boolean {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}
