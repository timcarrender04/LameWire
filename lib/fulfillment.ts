import type Stripe from "stripe";
import { CURRENCY, UNIT_AMOUNT, getCatalogFile } from "./catalog";
import { withOrders, type Order } from "./orders";

const FULFILLMENT_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);

type ApplyResult = { status: 200 | 500 };

function sessionOrderId(session: Stripe.Checkout.Session): string | null {
  return session.metadata?.order_id || session.client_reference_id || null;
}

function sessionMatchesOrder(session: Stripe.Checkout.Session, order: Order): boolean {
  if (order.stripeSessionId && order.stripeSessionId !== session.id) {
    return false;
  }
  if (session.metadata?.order_id && session.metadata.order_id !== order.id) {
    return false;
  }
  if (session.client_reference_id && session.client_reference_id !== order.id) {
    return false;
  }
  if (session.metadata?.file_id !== order.fileId) {
    return false;
  }
  if (session.amount_total !== order.amount || session.currency !== order.currency) {
    return false;
  }
  return true;
}

function nextStatus(session: Stripe.Checkout.Session, current: Order["status"]): Order["status"] {
  if (current === "paid") {
    return "paid";
  }
  if (session.payment_status === "paid") {
    return "paid";
  }
  if (session.status === "expired" || session.status === "complete") {
    return "failed";
  }
  return current;
}

export async function syncOrderFromSession(session: Stripe.Checkout.Session): Promise<void> {
  const orderId = sessionOrderId(session);
  if (!orderId) {
    return;
  }
  await withOrders((store) => {
    const order = store.orders.find((item) => item.id === orderId);
    if (!order || !sessionMatchesOrder(session, order)) {
      return;
    }
    order.status = nextStatus(session, order.status);
    order.stripeSessionId = order.stripeSessionId ?? session.id;
  });
}

async function applyEvent(
  session: Stripe.Checkout.Session,
  eventId: string,
): Promise<ApplyResult> {
  return withOrders((store) => {
    if (store.processedEventIds.includes(eventId)) {
      return { status: 200 };
    }

    const orderId = sessionOrderId(session);
    if (!orderId) {
      store.processedEventIds.push(eventId);
      return { status: 200 };
    }

    const order = store.orders.find((item) => item.id === orderId);
    if (!order) {
      return { status: 500 };
    }

    if (sessionMatchesOrder(session, order)) {
      order.status = nextStatus(session, order.status);
      order.stripeSessionId = order.stripeSessionId ?? session.id;
    }

    store.processedEventIds.push(eventId);
    return { status: 200 };
  });
}

export async function processWebhook(input: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
  stripe: Stripe;
}): Promise<{ status: 200 | 400 | 500 }> {
  let event: Stripe.Event;
  try {
    event = input.stripe.webhooks.constructEvent(
      input.rawBody,
      input.signature,
      input.webhookSecret,
    );
  } catch {
    return { status: 400 };
  }

  if (!FULFILLMENT_EVENTS.has(event.type)) {
    return { status: 200 };
  }

  const sessionId = (event.data.object as { id?: string }).id;
  if (!sessionId) {
    return { status: 400 };
  }

  const alreadyProcessed = await withOrders((store) =>
    store.processedEventIds.includes(event.id),
  );
  if (alreadyProcessed) {
    return { status: 200 };
  }

  let session: Stripe.Checkout.Session;
  try {
    session = await input.stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    return { status: 500 };
  }

  return applyEvent(session, event.id);
}

export function paidCatalogFile(session: Stripe.Checkout.Session) {
  const file = getCatalogFile(session.metadata?.file_id ?? "");
  const amountOk = session.amount_total === UNIT_AMOUNT && session.currency === CURRENCY;
  if (session.payment_status !== "paid" || !amountOk || !file) {
    return null;
  }
  return file;
}
