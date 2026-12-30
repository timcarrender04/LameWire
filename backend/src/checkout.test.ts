import type { DownloadEmailPayload, EmailSender } from "./email";
import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { catalog } from "../../app/src/shared/catalog";
import { app } from "./app";
import { signSessionToken } from "./auth";
import { linkGuestPurchases } from "./purchases";
import { getStripe } from "./stripe";
import { createCheckout } from "./checkout";
import { processWebhook, syncOrderFromSession } from "./fulfillment";
import { clearOrdersForTests, findOrder, findOrderByRequestKey, insertPendingOrder } from "./orders";
import { db } from "../prisma/db";

process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.SESSION_SECRET = "purchase-test-secret";
process.env.DEMO_MODE = "false";
const WEBHOOK_SECRET = "whsec_test_secret_value";
const ORIGIN = "http://localhost:3000";
process.env.FRONTEND_ORIGIN = ORIGIN;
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
    for (const [count, expectedAmount] of [[4, 396], [5, 399], [6, 594], [10, 990]]) {
      it(`charges ${expectedAmount} cents for ${count} files`, async (t) => {
        const ids = catalog.slice(0, count).map((file) => file.id);
        const stripe = getStripe();
        const couponId = "lamewire-five-usd-96";
        const retrieve = t.mock.method(stripe.coupons, "retrieve", async (id: string) => {
          assert.equal(id, couponId);
          throw Object.assign(new Error("Coupon not found"), { code: "resource_missing" });
        });
        const createCoupon = t.mock.method(stripe.coupons, "create", async (params: Stripe.CouponCreateParams) => {
          assert.equal(params.id, couponId);
          assert.equal(params.amount_off, 96);
          assert.equal(params.currency, "usd");
          assert.equal(params.duration, "once");
          return { id: couponId, amount_off: 96, currency: "usd", duration: "once", valid: true };
        });
        const create = t.mock.method(stripe.checkout.sessions, "create", async (params: Stripe.Checkout.SessionCreateParams) => {
          assert.deepEqual(params.discounts, count === 5 ? [{ coupon: couponId }] : undefined);
          assert.equal(params.line_items?.length, count);
          assert.ok(params.line_items?.every((item) => item.price_data?.unit_amount === 99));
          assert.equal(params.metadata?.file_ids, ids.join(","));
          assert.equal((await findOrderByRequestKey(REQUEST_KEY))?.amount, expectedAmount);
          return session({ amount_total: expectedAmount });
        });
        const response = await app.request("/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileIds: ids, requestKey: REQUEST_KEY, amount: 1, discounts: ["fake"] }),
        });
        assert.equal(response.status, 200);
        assert.equal(create.mock.callCount(), 1);
        assert.equal(retrieve.mock.callCount(), count === 5 ? 1 : 0);
        assert.equal(createCoupon.mock.callCount(), count === 5 ? 1 : 0);
      });
    }

    it("preserves the price of a five-file order saved before bundle pricing", async (t) => {
      const files = catalog.slice(0, 5);
      const fileIds = files.map((file) => file.id);
      const order = await insertPendingOrder({
        fileIds,
        requestKey: REQUEST_KEY,
        amount: 495,
        currency: "usd",
        idempotencyKey: REQUEST_KEY,
        successUrl: ORIGIN + "/checkout/success?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: ORIGIN + "/queue?cancelled=true",
        productNames: files.map((file) => file.name),
      });
      const stripe = stripeWith({
        create: async (params, options) => {
          assert.equal(params?.discounts, undefined);
          assert.equal(options?.idempotencyKey, REQUEST_KEY);
          return session({ amount_total: 495 });
        },
      });
      const retrieve = t.mock.method(stripe.coupons, "retrieve", async () => {
        throw new Error("Retry unexpectedly requested the bundle coupon");
      });
      const result = await createCheckout({ fileIds, requestKey: REQUEST_KEY, origin: ORIGIN, stripe });
      assert.equal(result.orderId, order.id);
      assert.equal(retrieve.mock.callCount(), 0);
    });

    it("leaves the order unlinked if Stripe returns the wrong total", async () => {
      const stripe = stripeWith({ create: async () => session({ amount_total: 1 }) });
      await assert.rejects(
        createCheckout({ fileId: catalog[0].id, requestKey: REQUEST_KEY, origin: ORIGIN, stripe }),
        /Stripe checkout total differs from the order/,
      );
      assert.equal((await findOrderByRequestKey(REQUEST_KEY))?.stripeSessionId, null);
    });

    it("charges two files at 99¢ each, ignores client prices and restricts downloads", async (t) => {
      const ids = ["fountain-pen-stand", "spur-gear"];
      const stripe = getStripe();
      let paid = session();
      const create = t.mock.method(stripe.checkout.sessions, "create", async (params: Stripe.Checkout.SessionCreateParams) => {
        const orderId = params.client_reference_id!;
        assert.equal(params.success_url, ORIGIN + "/checkout/success?session_id={CHECKOUT_SESSION_ID}");
        assert.equal(params.cancel_url, ORIGIN + "/queue?cancelled=true");
        assert.equal(params.metadata?.file_ids, ids.join(","));
        assert.equal(params.discounts, undefined);
        assert.equal(params.line_items?.length, 2);
        for (const [i, line] of params.line_items!.entries()) {
          assert.equal(line.quantity, 1);
          assert.equal(line.price_data?.unit_amount, 99);
          assert.equal(line.price_data?.currency, "usd");
          assert.equal(line.price_data?.product_data?.metadata?.file_id, ids[i]);
        }
        assert.equal((await findOrder(orderId))?.amount, 198);
        paid = session({ amount_total: 198, metadata: { order_id: orderId, file_ids: ids.join(",") } });
        return paid;
      });
      const checkout = (fileIds: string[]) => app.request("/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileIds, requestKey: REQUEST_KEY, amount: 1, price: 1, discounts: ["fake"] }),
      });
      for (const invalid of [[], ["unknown"], [ids[0], ids[0]]]) {
        assert.equal((await checkout(invalid)).status, 400);
      }
      assert.deepEqual(await (await checkout(ids)).json(), { url: paid.url });
      assert.equal((await checkout(ids)).status, 200);
      assert.equal((await checkout([ids[0]])).status, 400);
      assert.equal(create.mock.callCount(), 1);

      let current = paid;
      t.mock.method(stripe.checkout.sessions, "retrieve", async () => current);
      const download = (id: string) => app.request(`/download/${paid.id}?fileId=${id}`);
      for (const mismatch of [
        { payment_status: "unpaid" as const },
        { amount_total: 99 },
        { metadata: { ...paid.metadata, file_ids: "spur-gear,pen-cup" } },
      ]) {
        current = { ...paid, ...mismatch };
        assert.equal((await download(ids[0])).status, 403);
      }
      current = paid;
      const response = await app.request(`/checkout/sessions/${paid.id}`);
      const status = await response.json() as { files: { id: string }[] };
      assert.deepEqual(status.files.map((file) => file.id), ids);
      for (const id of ids) {
        const file = await download(id);
        assert.equal(file.status, 200);
        assert.equal(file.headers.get("Content-Type"), "model/stl");
      }
      assert.equal((await download("pen-cup")).status, 403);
    });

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
        create: async (params, options) => {
          calls += 1;
          // Stripe compares the entire metadata object when reusing a key.
          assert.equal(options?.idempotencyKey, REQUEST_KEY);
          assert.deepEqual(params?.metadata, {
            order_id: params?.client_reference_id,
            file_id: "spur-gear",
          });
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

      await assert.rejects(() => createCheckout(input), /timeout/);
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

    it("records the signed-in buyer once and restricts history to that buyer", async (t) => {
      const fileIds = ["fountain-pen-stand", "portrait-medallion"];
      const bearer = (id: string) => "Bearer " + signSessionToken(id, process.env.SESSION_SECRET!);
      const checkout = (authorization?: string) => app.request("/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": "bob",
          ...(authorization && { authorization }) },
        body: JSON.stringify({ fileIds, requestKey: REQUEST_KEY, userId: "bob" }),
      });
      t.mock.method(getStripe().checkout.sessions, "create", async () => session({ amount_total: 198 }));
      assert.equal((await checkout("Bearer alice.invalid")).status, 401);
      assert.equal((await checkout(bearer("alice"))).status, 200);
      assert.equal((await checkout(bearer("bob"))).status, 400);
      assert.equal((await checkout()).status, 400);
      const order = await findOrderByRequestKey(REQUEST_KEY);
      assert.equal(order?.userId, "alice");
      assert.ok(order);
      const paid = session({
        amount_total: 198, customer_email: "someone@example.com",
        metadata: { order_id: order.id, file_ids: fileIds.join(",") },
      });
      const stripe = stripeWith({ retrieve: async () => paid });
      await syncOrderFromSession(paid);
      assert.deepEqual(await db.orm.public.Purchase.all(), []);
      const send = (id: string) => deliver(stripe, id, "checkout.session.completed", paid.id);
      for (const result of await Promise.all([send("evt_a"), send("evt_b")])) {
        assert.equal(result.status, 200);
      }
      assert.equal((await send("evt_a")).status, 200);
      const rows = await db.orm.public.Purchase.all();
      assert.equal(rows.length, 1);
      const { purchasedAt } = rows[0];
      assert.ok(Number.isFinite(purchasedAt.getTime()));
      const purchase = { orderId: order.id, fileIds, amount: 198, currency: "usd" };
      assert.deepEqual(rows[0], {
        ...purchase, purchasedAt, userId: "alice", guestEmail: null, stripeSessionId: paid.id,
      });

      const history = (authorization: string, query = "") => app.request("/purchases" + query, {
        headers: { authorization, "x-user-id": "alice" },
      });
      const mine = await history(bearer("alice"));
      assert.equal(mine.headers.get("Cache-Control"), "private, no-store");
      assert.deepEqual(await mine.json(), {
        purchases: [{ ...purchase, purchasedAt: purchasedAt.toISOString() }],
      });
      assert.deepEqual(await (await history(bearer("bob"))).json(), { purchases: [] });
      assert.equal((await history(bearer("bob"), "?userId=alice")).status, 403);
      assert.equal((await history("Bearer alice.invalid")).status, 401);
      assert.equal((await app.request("/purchases", { headers: { "x-user-id": "alice" } })).status, 401);
    });

    it("links a guest payment only to a verified matching account and preserves ownership", async () => {
      const orderId = await seedPaidOrder();
      const paid = session({
        metadata: { order_id: orderId, file_id: "fountain-pen-stand" },
        customer_details: { email: "Buyer@Example.com" } as Stripe.Checkout.Session.CustomerDetails,
      });
      const stripe = stripeWith({ retrieve: async () => paid });
      const send = (id: string) => deliver(stripe, id, "checkout.session.completed", paid.id, async () => {});
      await send("evt_guest");
      const row = () => db.orm.public.Purchase.where({ orderId }).first();
      assert.equal((await row())?.guestEmail, "buyer@example.com");
      const buyer = { userId: "buyer", email: " buyer@example.com ", emailVerified: true };
      await linkGuestPurchases({ ...buyer, emailVerified: false });
      await linkGuestPurchases({ ...buyer, email: "other@example.com" });
      assert.equal((await row())?.userId, null);
      await linkGuestPurchases(buyer);
      await send("evt_guest_later");
      await linkGuestPurchases({ ...buyer, userId: "other" });
      assert.equal((await row())?.userId, "buyer");
      assert.equal((await row())?.guestEmail, null);
    });

    it("does not record unpaid or mismatched payments", async () => {
      const orderId = await seedPaidOrder();
      for (const [index, override] of [
        { payment_status: "unpaid" as const }, { amount_total: 1 }, { currency: "eur" },
      ].entries()) {
        const current = session({
          metadata: { order_id: orderId, file_id: "fountain-pen-stand" }, ...override,
        });
        const stripe = stripeWith({ retrieve: async () => current });
        const result = await deliver(stripe, "evt_bad_" + index, "checkout.session.completed", current.id);
        assert.equal(result.status, 200);
        assert.deepEqual(await db.orm.public.Purchase.all(), []);
      }
    });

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

    it("emails a separate download link for each paid queue item", async () => {
      const fileIds = ["fountain-pen-stand", "portrait-medallion"];
      const stripe = stripeWith({ create: async () => session({ amount_total: 198 }) });
      const { orderId } = await createCheckout({
        fileIds, requestKey: REQUEST_KEY, origin: ORIGIN, stripe,
      });
      stripe.checkout.sessions.retrieve = async () => session({
        amount_total: 198,
        customer_details: { email: "buyer@example.com" } as Stripe.Checkout.Session.CustomerDetails,
        metadata: { order_id: orderId, file_ids: fileIds.join(",") },
      });
      const sent: DownloadEmailPayload[] = [];
      const result = await deliver(
        stripe, "evt_queue", "checkout.session.completed", "cs_test_abc123",
        async (payload) => { sent.push(payload); },
      );
      assert.equal(result.status, 200);
      assert.equal(sent.length, 1);
      assert.deepEqual(sent[0].items.map(item => item.id), fileIds);
      for (const item of sent[0].items) {
        assert.ok(item.downloadUrl.endsWith(`/download/cs_test_abc123?fileId=${item.id}`));
      }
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
