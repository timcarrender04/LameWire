import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Stripe from "stripe";
import { createCheckout } from "./checkout";
import { processWebhook } from "./fulfillment";
import { findOrder } from "./orders";

const WEBHOOK_SECRET = "whsec_test_secret_value";
const ORIGIN = "http://localhost:3000";
const REQUEST_KEY = "11111111-1111-4111-8111-111111111111";

let ordersDir: string;
let previousOrdersPath: string | undefined;

function session(overrides: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return {
    id: "cs_test_abc123",
    object: "checkout.session",
    payment_status: "paid",
    status: "complete",
    amount_total: 99,
    currency: "usd",
    url: "https://checkout.stripe.com/c/pay/cs_test_abc123",
    metadata: {},
    client_reference_id: null,
    ...overrides,
  } as Stripe.Checkout.Session;
}

function stripeWith(handlers: {
  create?: Stripe["checkout"]["sessions"]["create"];
  retrieve?: Stripe["checkout"]["sessions"]["retrieve"];
}): Stripe {
  const stripe = new Stripe("sk_test_dummy");
  if (handlers.create) {
    stripe.checkout.sessions.create = handlers.create;
  }
  if (handlers.retrieve) {
    stripe.checkout.sessions.retrieve = handlers.retrieve;
  }
  return stripe;
}

beforeEach(async () => {
  ordersDir = await fs.mkdtemp(path.join(os.tmpdir(), "lamewire-orders-"));
  previousOrdersPath = process.env.ORDERS_PATH;
  process.env.ORDERS_PATH = path.join(ordersDir, "orders.json");
});

afterEach(async () => {
  if (previousOrdersPath === undefined) {
    delete process.env.ORDERS_PATH;
  } else {
    process.env.ORDERS_PATH = previousOrdersPath;
  }
  await fs.rm(ordersDir, { recursive: true, force: true });
});

describe("payments", { concurrency: 1 }, () => {
describe("checkout", () => {
  it("records the order before calling Stripe", async () => {
    let sawPendingOrder = false;
    const stripe = stripeWith({
      create: async (params) => {
        assert.equal(params?.ui_mode, "hosted_page");
        assert.equal(params?.mode, "payment");
        assert.equal(params?.managed_payments?.enabled, false);
        assert.equal(params?.payment_method_types, undefined);
        assert.equal(params?.line_items?.[0]?.price_data?.unit_amount, 99);
        const raw = await fs.readFile(process.env.ORDERS_PATH!, "utf8");
        const store = JSON.parse(raw) as { orders: Array<{ status: string; stripeSessionId: string | null }> };
        assert.equal(store.orders.length, 1);
        assert.equal(store.orders[0]?.status, "pending");
        assert.equal(store.orders[0]?.stripeSessionId, null);
        sawPendingOrder = true;
        return session();
      },
    });

    const result = await createCheckout({
      fileId: "calibration-cube",
      requestKey: REQUEST_KEY,
      origin: ORIGIN,
      stripe,
    });

    assert.equal(sawPendingOrder, true);
    assert.equal(result.url, "https://checkout.stripe.com/c/pay/cs_test_abc123");
    const order = await findOrder(result.orderId);
    assert.equal(order?.stripeSessionId, "cs_test_abc123");
    assert.equal(order?.status, "pending");
  });

  it("returns the original session when the same request is repeated", async () => {
    let calls = 0;
    const stripe = stripeWith({
      create: async () => {
        calls += 1;
        return session();
      },
    });
    const input = {
      fileId: "calibration-cube",
      requestKey: REQUEST_KEY,
      origin: ORIGIN,
      stripe,
    };

    const first = await createCheckout(input);
    const second = await createCheckout(input);

    assert.equal(calls, 1);
    assert.equal(second.url, first.url);
    assert.equal(second.orderId, first.orderId);
  });

  it("retries a Stripe call that failed after the order was saved", async () => {
    let calls = 0;
    const stripe = stripeWith({
      create: async () => {
        calls += 1;
        if (calls === 1) {
          throw new Error("timeout");
        }
        return session();
      },
    });
    const input = {
      fileId: "cable-clip",
      requestKey: REQUEST_KEY,
      origin: ORIGIN,
      stripe,
    };

    await assert.rejects(() => createCheckout(input));
    const result = await createCheckout(input);

    assert.equal(calls, 2);
    assert.equal(result.url, "https://checkout.stripe.com/c/pay/cs_test_abc123");
  });

  it("fulfills from a webhook that arrives before the session id is saved", async () => {
    const stripe = stripeWith({
      create: async (params) => {
        const orderId = params.client_reference_id!;
        const paid = session({
          metadata: { order_id: orderId, file_id: "bench-hook" },
          client_reference_id: orderId,
        });
        stripe.checkout.sessions.retrieve = async () => paid;
        const payload = JSON.stringify({
          id: "evt_early",
          object: "event",
          type: "checkout.session.completed",
          data: { object: { id: paid.id, object: "checkout.session" } },
        });
        const signature = await stripe.webhooks.generateTestHeaderStringAsync({
          payload,
          secret: WEBHOOK_SECRET,
        });
        const webhook = await processWebhook({
          rawBody: payload,
          signature,
          webhookSecret: WEBHOOK_SECRET,
          stripe,
        });
        assert.equal(webhook.status, 200);
        return paid;
      },
    });

    const result = await createCheckout({
      fileId: "bench-hook",
      requestKey: REQUEST_KEY,
      origin: ORIGIN,
      stripe,
    });
    const order = await findOrder(result.orderId);
    assert.equal(order?.status, "paid");
    assert.equal(order?.stripeSessionId, "cs_test_abc123");
    assert.equal(order?.sessionUrl, "https://checkout.stripe.com/c/pay/cs_test_abc123");
  });
});

describe("webhooks", () => {
  async function seedPaidOrder() {
    const stripe = stripeWith({
      create: async () => session(),
    });
    const created = await createCheckout({
      fileId: "calibration-cube",
      requestKey: REQUEST_KEY,
      origin: ORIGIN,
      stripe,
    });
    return created.orderId;
  }

  async function deliver(
    stripe: Stripe,
    eventId: string,
    type: string,
    sessionId: string,
  ) {
    const payload = JSON.stringify({
      id: eventId,
      object: "event",
      type,
      data: { object: { id: sessionId, object: "checkout.session" } },
    });
    const signature = await stripe.webhooks.generateTestHeaderStringAsync({
      payload,
      secret: WEBHOOK_SECRET,
    });
    return processWebhook({
      rawBody: payload,
      signature,
      webhookSecret: WEBHOOK_SECRET,
      stripe,
    });
  }

  it("ignores a duplicate event", async () => {
    const orderId = await seedPaidOrder();
    let retrieves = 0;
    const stripe = stripeWith({
      retrieve: async () => {
        retrieves += 1;
        return session({
          metadata: { order_id: orderId, file_id: "calibration-cube" },
          client_reference_id: orderId,
        });
      },
    });

    const first = await deliver(stripe, "evt_dup", "checkout.session.completed", "cs_test_abc123");
    const second = await deliver(stripe, "evt_dup", "checkout.session.completed", "cs_test_abc123");

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(retrieves, 1);
    assert.equal((await findOrder(orderId))?.status, "paid");
  });

  it("keeps a paid order when a later event retrieves an unpaid session", async () => {
    const orderId = await seedPaidOrder();
    const stripe = stripeWith({
      retrieve: async () =>
        session({
          payment_status: "paid",
          metadata: { order_id: orderId, file_id: "calibration-cube" },
          client_reference_id: orderId,
        }),
    });
    await deliver(stripe, "evt_paid", "checkout.session.completed", "cs_test_abc123");

    stripe.checkout.sessions.retrieve = async () =>
      session({
        payment_status: "unpaid",
        status: "complete",
        metadata: { order_id: orderId, file_id: "calibration-cube" },
        client_reference_id: orderId,
      });
    const older = await deliver(
      stripe,
      "evt_old_failed",
      "checkout.session.async_payment_failed",
      "cs_test_abc123",
    );

    assert.equal(older.status, 200);
    assert.equal((await findOrder(orderId))?.status, "paid");
  });

  it("asks Stripe to retry when the order is not saved yet", async () => {
    const stripe = stripeWith({
      retrieve: async () =>
        session({
          metadata: { order_id: "missing-order", file_id: "calibration-cube" },
          client_reference_id: "missing-order",
        }),
    });

    const result = await deliver(
      stripe,
      "evt_early",
      "checkout.session.completed",
      "cs_test_abc123",
    );
    assert.equal(result.status, 500);
  });

  it("does not fulfill an amount mismatch", async () => {
    const orderId = await seedPaidOrder();
    const stripe = stripeWith({
      retrieve: async () =>
        session({
          amount_total: 500,
          metadata: { order_id: orderId, file_id: "calibration-cube" },
          client_reference_id: orderId,
        }),
    });

    const result = await deliver(stripe, "evt_mismatch", "checkout.session.completed", "cs_test_abc123");
    assert.equal(result.status, 200);
    assert.equal((await findOrder(orderId))?.status, "pending");
  });

  it("rejects a bad signature", async () => {
    const stripe = new Stripe("sk_test_dummy");
    const result = await processWebhook({
      rawBody: "{}",
      signature: "t=1,v1=bad",
      webhookSecret: WEBHOOK_SECRET,
      stripe,
    });
    assert.equal(result.status, 400);
  });
});
});
