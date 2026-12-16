import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import {
  CURRENCY,
  INTEGRATION_IDENTIFIER,
  UNIT_AMOUNT,
  getCatalogFile,
} from "./catalog";
import { withOrders, type Order } from "./orders";

const REQUEST_KEY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class CheckoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckoutError";
  }
}

export async function createCheckout(input: {
  fileId: string;
  requestKey: string;
  origin: string;
  stripe: Stripe;
}): Promise<{ url: string; orderId: string }> {
  const file = getCatalogFile(input.fileId);
  if (!file) {
    throw new CheckoutError("Unknown file");
  }
  if (!REQUEST_KEY.test(input.requestKey)) {
    throw new CheckoutError("Invalid request");
  }
  if (!/^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(input.origin)) {
    throw new CheckoutError("Invalid origin");
  }

  const order = await withOrders((store) => {
    const existing = store.orders.find((item) => item.requestKey === input.requestKey);
    if (existing) {
      if (existing.fileId !== file.id) {
        throw new CheckoutError("Request key already used");
      }
      return existing;
    }

    const created: Order = {
      id: randomUUID(),
      requestKey: input.requestKey,
      fileId: file.id,
      amount: UNIT_AMOUNT,
      currency: CURRENCY,
      status: "pending",
      stripeSessionId: null,
      sessionUrl: null,
      idempotencyKey: input.requestKey,
      createdAt: new Date().toISOString(),
      params: {
        success_url: `${input.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${input.origin}/checkout/cancelled`,
        product_name: file.name,
      },
    };
    store.orders.push(created);
    return created;
  });

  if (order.sessionUrl) {
    return { url: order.sessionUrl, orderId: order.id };
  }

  const session = await input.stripe.checkout.sessions.create(
    {
      mode: "payment",
      ui_mode: "hosted_page",
      client_reference_id: order.id,
      metadata: {
        order_id: order.id,
        file_id: order.fileId,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: order.currency,
            unit_amount: order.amount,
            product_data: {
              name: order.params.product_name,
              metadata: { file_id: order.fileId },
            },
          },
        },
      ],
      success_url: order.params.success_url,
      cancel_url: order.params.cancel_url,
      integration_identifier: INTEGRATION_IDENTIFIER,
      // This sandbox turns Managed Payments on by default. Week 2 is a
      // standard one-time Checkout, so keep Stripe from requiring a tax code.
      managed_payments: { enabled: false },
    },
    { idempotencyKey: order.idempotencyKey },
  );

  if (!session.url) {
    throw new CheckoutError("Checkout session has no URL");
  }

  await withOrders((store) => {
    const current = store.orders.find((item) => item.id === order.id);
    if (!current) {
      throw new CheckoutError("Order disappeared");
    }
    if (current.stripeSessionId && current.stripeSessionId !== session.id) {
      throw new CheckoutError("Checkout session mismatch");
    }
    current.stripeSessionId = current.stripeSessionId ?? session.id;
    current.sessionUrl = current.sessionUrl ?? session.url;
  });

  return { url: session.url, orderId: order.id };
}
