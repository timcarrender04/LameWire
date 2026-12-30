import type Stripe from "stripe";
import {
  catalog,
  CURRENCY,
  INTEGRATION_IDENTIFIER,
  UNIT_AMOUNT,
  getCatalogFile,
} from "../../app/src/shared/catalog";
import { queuePrice } from "../../app/src/shared/pricing";
import { bundleCoupon } from "./bundle";
import {
  attachCheckoutSession,
  findOrderByRequestKey,
  insertPendingOrder,
  isUniqueViolation,
  type Order,
} from "./orders";

const REQUEST_KEY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class CheckoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckoutError";
  }
}

async function orderForRequest(input: {
  userId: string | null;
  requestKey: string;
  fileIds: string[];
  amount: number;
  origin: string;
  productNames: string[];
}): Promise<Order> {
  const existing = await findOrderByRequestKey(input.requestKey);
  if (existing) {
    if (existing.userId !== input.userId || existing.fileIds.join(",") !== input.fileIds.join(",")) {
      throw new CheckoutError("Request key already used");
    }
    return existing;
  }

  try {
    return await insertPendingOrder({
      userId: input.userId,
      requestKey: input.requestKey,
      fileIds: input.fileIds,
      amount: input.amount,
      currency: CURRENCY,
      idempotencyKey: input.requestKey,
      successUrl: `${input.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${input.origin}/queue?cancelled=true`,
      productNames: input.productNames,
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
    const raced = await findOrderByRequestKey(input.requestKey);
    if (!raced || raced.userId !== input.userId || raced.fileIds.join(",") !== input.fileIds.join(",")) {
      throw new CheckoutError("Request key already used");
    }
    return raced;
  }
}

export async function createCheckout(input: {
  userId?: string | null;
  fileId?: string;
  fileIds?: string[];
  requestKey: string;
  origin: string;
  stripe: Stripe;
}): Promise<{ url: string; orderId: string }> {
  const ids = input.fileIds ?? (input.fileId ? [input.fileId] : []);
  if (!ids.length || ids.length > catalog.length || new Set(ids).size !== ids.length ||
      ids.join(",").length > 500) {
    throw new CheckoutError("Invalid queue");
  }
  const files = ids.map((id) => {
    const file = getCatalogFile(id);
    if (!file || id.includes(",")) throw new CheckoutError("Unknown file");
    return file;
  });
  if (!REQUEST_KEY.test(input.requestKey)) {
    throw new CheckoutError("Invalid request");
  }
  if (!/^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(input.origin)) {
    throw new CheckoutError("Invalid origin");
  }

  const order = await orderForRequest({
    userId: input.userId ?? null,
    requestKey: input.requestKey,
    fileIds: ids,
    amount: queuePrice(files.length).total,
    origin: input.origin,
    productNames: files.map((file) => file.name),
  });

  if (order.sessionUrl) {
    return { url: order.sessionUrl, orderId: order.id };
  }

  // Preserve the order's original price when retrying after a timeout.
  const savings = order.fileIds.length * UNIT_AMOUNT - order.amount;
  const discounts = savings > 0
    ? [{ coupon: await bundleCoupon(input.stripe, savings) }]
    : undefined;

  const session = await input.stripe.checkout.sessions.create(
    {
      mode: "payment",
      discounts,
      ui_mode: "hosted_page",
      client_reference_id: order.id,
      metadata: {
        order_id: order.id,
        // Single-file retries must match sessions created before queue checkout.
        ...(order.fileIds.length === 1
          ? { file_id: order.fileIds[0] }
          : { file_ids: order.fileIds.join(",") }),
      },
      line_items: order.fileIds.map((id, index) => ({
        quantity: 1,
        price_data: {
          currency: order.currency,
          unit_amount: UNIT_AMOUNT,
          product_data: {
            name: order.params.product_names[index],
            metadata: { file_id: id },
          },
        },
      })),
      success_url: order.params.success_url,
      cancel_url: order.params.cancel_url,
      integration_identifier: INTEGRATION_IDENTIFIER,
      // This sandbox turns Managed Payments on by default. Week 2 is a
      // standard one-time Checkout, so keep Stripe from requiring a tax code.
      managed_payments: { enabled: false },
    },
    { idempotencyKey: order.idempotencyKey },
  );

  if (session.amount_total !== order.amount || session.currency !== order.currency) {
    throw new Error("Stripe checkout total differs from the order");
  }
  if (!session.url) {
    throw new CheckoutError("Checkout session has no URL");
  }

  const saved = await attachCheckoutSession(order.id, { id: session.id, url: session.url });
  if (saved === "missing") {
    throw new CheckoutError("Order disappeared");
  }
  if (saved === "mismatch") {
    throw new CheckoutError("Checkout session mismatch");
  }

  return { url: session.url, orderId: order.id };
}
