import { db } from "../prisma/db";
import type { Models } from "../prisma/contract";
import { normalizePurchaseEmail } from "./purchases";

export type OrderStatus = "pending" | "paid" | "failed";

export type Order = {
  id: string;
  userId: string | null;
  requestKey: string;
  fileIds: string[];
  amount: number;
  currency: "usd";
  status: OrderStatus;
  stripeSessionId: string | null;
  sessionUrl: string | null;
  idempotencyKey: string;
  createdAt: string;
  params: {
    success_url: string;
    cancel_url: string;
    product_names: string[];
  };
};

export type NewOrder = {
  userId?: string | null;
  requestKey: string;
  fileIds: string[];
  amount: number;
  currency: "usd";
  idempotencyKey: string;
  successUrl: string;
  cancelUrl: string;
  productNames: string[];
};

export type OrderProgress = {
  status: OrderStatus;
  stripeSessionId: string | null;
};

type OrderRow = Models.public_Order;

// Preserve legacy scalar orders. Queue snapshots use JSON in the existing
// text columns so a retry can reproduce Stripe's original line items.
function encodeList(values: string[]): string {
  return values.length === 1 && !values[0].startsWith("[") ? values[0] : JSON.stringify(values);
}

function decodeList(value: string): string[] {
  return value.startsWith("[") ? JSON.parse(value) : [value];
}

function toOrder(row: OrderRow): Order {
  if (row.currency !== "usd") {
    throw new Error("Order currency is not usd");
  }
  return {
    id: row.id,
    userId: row.userId,
    requestKey: row.requestKey,
    fileIds: decodeList(row.fileId),
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    stripeSessionId: row.stripeSessionId,
    sessionUrl: row.sessionUrl,
    idempotencyKey: row.idempotencyKey,
    createdAt: row.createdAt.toISOString(),
    params: {
      success_url: row.successUrl,
      cancel_url: row.cancelUrl,
      product_names: decodeList(row.productName),
    },
  };
}

export function isUniqueViolation(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if ("sqlState" in current && current.sqlState === "23505") {
      return true;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

export async function findOrderByRequestKey(requestKey: string): Promise<Order | undefined> {
  const row = await db.orm.public.Order.where({ requestKey }).first();
  return row ? toOrder(row) : undefined;
}

export async function findOrder(id: string): Promise<Order | undefined> {
  const row = await db.orm.public.Order.where({ id }).first();
  return row ? toOrder(row) : undefined;
}

export async function insertPendingOrder(input: NewOrder): Promise<Order> {
  const row = await db.orm.public.Order.create({
    userId: input.userId ?? null,
    requestKey: input.requestKey,
    fileId: encodeList(input.fileIds),
    amount: input.amount,
    currency: input.currency,
    status: "pending",
    idempotencyKey: input.idempotencyKey,
    successUrl: input.successUrl,
    cancelUrl: input.cancelUrl,
    productName: encodeList(input.productNames),
  });
  return toOrder(row);
}

export async function attachCheckoutSession(
  orderId: string,
  session: { id: string; url: string },
): Promise<"ok" | "missing" | "mismatch"> {
  return db.transaction(async (tx) => {
    const row = await tx.orm.public.Order.where({ id: orderId }).forUpdate().first();
    if (!row) {
      return "missing";
    }
    if (row.stripeSessionId && row.stripeSessionId !== session.id) {
      return "mismatch";
    }
    if (row.stripeSessionId === session.id && row.sessionUrl) {
      return "ok";
    }
    await tx.orm.public.Order.where({ id: orderId }).updateAndCount({
      stripeSessionId: row.stripeSessionId ?? session.id,
      sessionUrl: row.sessionUrl ?? session.url,
    });
    return "ok";
  });
}

export async function hasProcessedEvent(eventId: string): Promise<boolean> {
  const row = await db.orm.public.StripeEvent.where({ id: eventId }).first();
  return row !== null;
}

export async function updateOrder(
  orderId: string,
  decide: (order: Order) => OrderProgress | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await tx.orm.public.Order.where({ id: orderId }).forUpdate().first();
    if (!row) {
      return;
    }
    const next = decide(toOrder(row));
    if (!next) {
      return;
    }
    await tx.orm.public.Order.where({ id: orderId }).updateAndCount({
      status: next.status,
      stripeSessionId: next.stripeSessionId,
    });
  });
}

export async function consumeStripeEvent(input: {
  eventId: string;
  orderId: string | null;
  payment: { email: string | null } | null;
  decide: (order: Order) => OrderProgress | null;
}): Promise<"duplicate" | "missing-order" | "recorded"> {
  return db.transaction(async (tx) => {
    const existing = await tx.orm.public.StripeEvent.where({ id: input.eventId }).first();
    if (existing) {
      return "duplicate";
    }

    if (input.orderId) {
      const row = await tx.orm.public.Order.where({ id: input.orderId }).forUpdate().first();
      if (!row) {
        return "missing-order";
      }
      const order = toOrder(row);
      const next = input.decide(order);
      if (next) {
        await tx.orm.public.Order.where({ id: input.orderId }).updateAndCount({
          status: next.status,
          stripeSessionId: next.stripeSessionId,
        });
        // The order lock also serializes different events for the same session.
        // A success-page refresh may already have marked the order paid.
        if (input.payment && next.status === "paid" && next.stripeSessionId &&
            !await tx.orm.public.Purchase.where({ orderId: order.id }).first()) {
          await tx.orm.public.Purchase.create({
            orderId: order.id,
            stripeSessionId: next.stripeSessionId,
            userId: order.userId,
            guestEmail: order.userId ? null : normalizePurchaseEmail(input.payment.email),
            fileIds: order.fileIds,
            amount: order.amount,
            currency: order.currency,
          });
        }
      }
    }

    try {
      await tx.orm.public.StripeEvent.create({ id: input.eventId });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return "duplicate";
      }
      throw error;
    }
    return "recorded";
  });
}

export async function claimDownloadEmailSend(orderId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const row = await tx.orm.public.Order.where({ id: orderId }).forUpdate().first();
    if (!row || row.status !== "paid" || row.downloadEmailSentAt !== null) {
      return false;
    }
    await tx.orm.public.Order.where({ id: orderId }).updateAndCount({
      downloadEmailSentAt: new Date(),
    });
    return true;
  });
}

export async function clearDownloadEmailClaim(orderId: string): Promise<void> {
  await db.orm.public.Order.where({ id: orderId }).updateAndCount({
    downloadEmailSentAt: null,
  });
}

export async function clearOrdersForTests(): Promise<void> {
  await db.orm.public.Purchase.where((fields) => fields.orderId.neq("")).deleteAll();
  await db.orm.public.StripeEvent.where((fields) => fields.id.neq("")).deleteAll();
  await db.orm.public.Order.where((fields) => fields.id.neq("")).deleteAll();
}
