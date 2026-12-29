import { it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDemoMode, loadEnvironment, validateStripeEnvironment } from "./env";

it("requires a nonblank secret at startup outside demo mode", () => {
  for (const env of [{}, { STRIPE_SECRET_KEY: "" }, { STRIPE_SECRET_KEY: "  " }]) {
    assert.throws(() => validateStripeEnvironment(env), /STRIPE_SECRET_KEY.*\.env\.local/);
  }
  assert.doesNotThrow(() => validateStripeEnvironment({ STRIPE_SECRET_KEY: "test-only" }));
});

it("only explicit demo mode permits startup without a secret", () => {
  assert.doesNotThrow(() => validateStripeEnvironment({ DEMO_MODE: "true" }));
  for (const value of [undefined, "false", "1", "TRUE"]) {
    assert.equal(isDemoMode({ DEMO_MODE: value }), false);
    assert.throws(() => validateStripeEnvironment({ DEMO_MODE: value }));
  }
});

it("loads .env.local ahead of .env without overriding host variables", () => {
  const root = mkdtempSync(join(tmpdir(), "lamewire-env-"));
  const names = ["LAMEWIRE_TEST_HOST", "LAMEWIRE_TEST_LOCAL", "LAMEWIRE_TEST_DEFAULT"];
  const previous = names.map((name) => process.env[name]);
  try {
    for (const name of names) delete process.env[name];
    process.env.LAMEWIRE_TEST_HOST = "host";
    writeFileSync(join(root, ".env.local"), "LAMEWIRE_TEST_HOST=local\nLAMEWIRE_TEST_LOCAL=local\n");
    writeFileSync(join(root, ".env"), "LAMEWIRE_TEST_HOST=default\nLAMEWIRE_TEST_LOCAL=default\nLAMEWIRE_TEST_DEFAULT=default\n");
    loadEnvironment(root);
    assert.deepEqual(names.map((name) => process.env[name]), ["host", "local", "default"]);
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
    rmSync(root, { recursive: true, force: true });
  }
});

it("stops API startup before listening when the secret is missing", () => {
  const result = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./server.ts", import.meta.url))], {
    env: { ...process.env, DEMO_MODE: "false", STRIPE_SECRET_KEY: "" },
    encoding: "utf8",
    timeout: 10_000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /STRIPE_SECRET_KEY is required/);
  assert.doesNotMatch(result.stdout, /API listening/);
});

it("demo mode rejects payment routes and Stripe client creation even with a key configured", async () => {
  const previous = {
    DEMO_MODE: process.env.DEMO_MODE,
    DATABASE_URL: process.env.DATABASE_URL,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  };
  try {
    process.env.DEMO_MODE = "true";
    process.env.STRIPE_SECRET_KEY = "test-only";
    process.env.DATABASE_URL ??= "postgresql://lamewire:lamewire@localhost:5433/lamewire_test";
    const { getStripe } = await import("./stripe");
    assert.throws(() => getStripe(), /Stripe is disabled in demo mode/);
    const { app } = await import("./app");
    for (const [path, method] of [
      ["/checkout", "POST"],
      ["/checkout/sessions/cs_test_demo", "GET"],
      ["/download/cs_test_demo", "GET"],
      ["/webhooks/stripe", "POST"],
    ]) {
      const response = await app.request(path, { method });
      assert.equal(response.status, 503, `${method} ${path}`);
      assert.match((await response.json()).error, /disabled in demo mode/);
    }
    const { db } = await import("../prisma/db");
    await db.close();
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
