import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

// Host-provided variables win, then .env.local, then .env defaults.
export function loadEnvironment(root = repoRoot): void {
  config({ path: [resolve(root, ".env.local"), resolve(root, ".env")], quiet: true });
}

export function isDemoMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DEMO_MODE === "true";
}

export function validateStripeEnvironment(env: NodeJS.ProcessEnv = process.env): void {
  if (!isDemoMode(env) && !env.STRIPE_SECRET_KEY?.trim()) {
    throw new Error(
      "STRIPE_SECRET_KEY is required. Set it in the repo-root .env.local or host environment, or set DEMO_MODE=true to browse without payments.",
    );
  }
}

loadEnvironment();
