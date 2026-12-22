import type { DownloadEmailPayload, EmailSender } from "./email";
import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { createCheckout } from "./checkout";
import { processWebhook } from "./fulfillment";
import { clearOrdersForTests, findOrder, findOrderByRequestKey } from "./orders";
import { db } from "../prisma/db";

const WEBHOOK_SECRET = "whsec_test_secret_value";
const ORIGIN = "http://localhost:3000";
const REQUEST_KEY = "11111111-1111-4111-8111-111111111111";

function session(overrides: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return {
    id: "cs_test_abc123",
    object: "checkout.session",
    payment_status: "paid",
    status: "complete",
    amount_total: 99,
    currency: "usd",
    url: "https://stripe.com",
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
  await clearOrdersForTests();
});

after(async () => {
  await db.close();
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
          const pending = await findOrderByRequestKey(REQUEST_KEY);
          assert.equal(pending?.status, "pending");
          assert.equal(pending?.stripeSessionId, null);
          sawPendingOrder = true;
          return session();
        },
      });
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
        assert.equal(params?.cancel_url, `${ORIGIN}/queue?cancelled=true`);
        const pending = await findOrderByRequestKey(REQUEST_KEY);
        assert.equal(pending?.status, "pending");
        assert.equal(pending?.stripeSessionId, null);
        sawPendingOrder = true;
        return session();
      },
    });

      const result = await createCheckout({
        fileId: "fountain-pen-stand",
        requestKey: REQUEST_KEY,
        origin: ORIGIN,
        stripe,
      });

      assert.equal(sawPendingOrder, true);
      assert.equal(result.url, "https://stripe.com");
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
        fileId: "fountain-pen-stand",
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
        fileId: "spur-gear",
        requestKey: REQUEST_KEY,
        origin: ORIGIN,
        stripe,
      };

      await assert.rejects(() => createCheckout(input));
      const result = await createCheckout(input);

      assert.equal(calls, 2);
      assert.equal(result.url, "https://stripe.com");
    });

    it("fulfills from a webhook that arrives before the session id is saved", async () => {
      const stripe = stripeWith({
        create: async (params) => {
          const orderId = params.client_reference_id!;
          const paid = session({
            metadata: { order_id: orderId, file_id: "seasoning-holder" },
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
        fileId: "seasoning-holder",
        requestKey: REQUEST_KEY,
        origin: ORIGIN,
        stripe,
      });
      const order = await findOrder(result.orderId);
      assert.equal(order?.status, "paid");
      assert.equal(order?.stripeSessionId, "cs_test_abc123");
      assert.equal(order?.sessionUrl, "https://stripe.com");
    });
  });

  describe("webhooks", () => {
    async function seedPaidOrder() {
      const stripe = stripeWith({
        create: async () => session(),
      });
      const created = await createCheckout({
        fileId: "fountain-pen-stand",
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
      sendEmail?: EmailSender,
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
        sendEmail,
      });
    }

    it("ignores a duplicate event", async () => {
      const orderId = await seedPaidOrder();
      let retrieves = 0;
      const stripe = stripeWith({
        retrieve: async () => {
          retrieves += 1;
          return session({
            metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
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
            metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
            client_reference_id: orderId,
          }),
      });
      await deliver(stripe, "evt_paid", "checkout.session.completed", "cs_test_abc123");

      stripe.checkout.sessions.retrieve = async () =>
        session({
          payment_status: "unpaid",
          status: "complete",
          metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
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
            metadata: { order_id: "missing-order", file_id: "fountain-pen-stand" },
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
            metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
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

    it("emails the buyer once with a working download link upon payment", async () => {
      const orderId = await seedPaidOrder();
      const sent = new Array<DownloadEmailPayload>();
      const stripe = stripeWith({
        retrieve: async () =>
          session({
            id: "cs_test_abc123",
            payment_status: "paid",
            customer_details: { email: "buyer@example.com" } as Stripe.Checkout.Session.CustomerDetails,
            metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
            client_reference_id: orderId,
          }),
      });

      const result = await deliver(
        stripe,
        "evt_email_once",
        "checkout.session.completed",
        "cs_test_abc123",
        async (payload) => {
          sent.push(payload);
        },
      );

      assert.equal(result.status, 200);
      assert.equal(sent.length, 1);
      const firstEmail = sent.at(0)!;
      const firstItem = firstEmail.items.at(0)!;
      assert.equal(firstEmail.to, "buyer@example.com");
      assert.equal(firstEmail.items.length, 1);
      assert.equal(firstItem.id, "fountain-pen-stand");
      assert.ok(firstItem.downloadUrl.endsWith("/download/cs_test_abc123"));
    });

    it("does not send duplicate emails on re-delivered webhooks or second paid events", async () => {
      const orderId = await seedPaidOrder();
      const sent = new Array<DownloadEmailPayload>();
      const stripe = stripeWith({
        retrieve: async () =>
          session({
            id: "cs_test_abc123",
            payment_status: "paid",
            customer_details: { email: "buyer@example.com" } as Stripe.Checkout.Session.CustomerDetails,
            metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
            client_reference_id: orderId,
          }),
      });

      const sender: EmailSender = async (payload) => {
        sent.push(payload);
      };

      const first = await deliver(stripe, "evt_email_1", "checkout.session.completed", "cs_test_abc123", sender);
      const replay = await deliver(stripe, "evt_email_1", "checkout.session.completed", "cs_test_abc123", sender);
      const secondEvent = await deliver(
        stripe,
        "evt_email_2",
        "checkout.session.async_payment_succeeded",
        "cs_test_abc123",
        sender,
      );

      assert.equal(first.status, 200);
      assert.equal(replay.status, 200);
      assert.equal(secondEvent.status, 200);
      assert.equal(sent.length, 1);
    });

    it("logs email failures without breaking the 200 webhook response", async () => {
      const orderId = await seedPaidOrder();
      const stripe = stripeWith({
        retrieve: async () =>
          session({
            id: "cs_test_abc123",
            payment_status: "paid",
            customer_details: { email: "buyer@example.com" } as Stripe.Checkout.Session.CustomerDetails,
            metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
            client_reference_id: orderId,
          }),
      });

      const result = await deliver(
        stripe,
        "evt_email_fail",
        "checkout.session.completed",
        "cs_test_abc123",
        async () => {
          throw new Error("SMTP connection refused");
        },
      );

      assert.equal(result.status, 200);
    });
  });
});
