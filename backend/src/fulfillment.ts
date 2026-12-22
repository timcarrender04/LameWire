import type Stripe from "stripe";
import { CURRENCY, UNIT_AMOUNT, getCatalogFile } from "../../app/src/shared/catalog";
import {
  buildDownloadUrl,
  defaultEmailSender,
  type EmailSender,
} from "./email";
import {
  claimDownloadEmailSend,
  clearDownloadEmailClaim,
  consumeStripeEvent,
  hasProcessedEvent,
  updateOrder,
  type Order,
} from "./orders";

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

function progressFor(session: Stripe.Checkout.Session, order: Order) {
  if (!sessionMatchesOrder(session, order)) {
    return null;
  }
  return {
    status: nextStatus(session, order.status),
    stripeSessionId: order.stripeSessionId ?? session.id,
  };
}

export async function syncOrderFromSession(session: Stripe.Checkout.Session): Promise<void> {
  const orderId = sessionOrderId(session);
  if (!orderId) {
    return;
  }
  await updateOrder(orderId, (order) => progressFor(session, order));
}

async function applyEvent(
  session: Stripe.Checkout.Session,
  eventId: string,
  sendEmail: EmailSender = defaultEmailSender,
): Promise<ApplyResult> {
  const result = await consumeStripeEvent({
    eventId,
    orderId: sessionOrderId(session),
    decide: (order) => progressFor(session, order),
  });
  if (result === "missing-order") {
    return { status: 500 };
  }

  if (result === "recorded") {
    const orderId = sessionOrderId(session);
    const file = paidCatalogFile(session);
    const recipient = session.customer_details?.email;

    if (orderId && file && recipient) {
      const claimed = await claimDownloadEmailSend(orderId);
      if (claimed) {
        try {
          await sendEmail({
            to: recipient,
            sessionId: session.id,
            items: [
              {
                id: file.id,
                name: file.name,
                downloadUrl: buildDownloadUrl(session.id),
              },
            ],
          });
        } catch (error) {
          await clearDownloadEmailClaim(orderId);
          console.error(
            `Failed to send download email for session ${session.id}:`,
            error instanceof Error ? error.message : "unknown error",
          );
        }
      }
    }
  }

  return { status: 200 };
}

export async function processWebhook(input: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
  stripe: Stripe;
  sendEmail?: EmailSender;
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

  if (await hasProcessedEvent(event.id)) {
    return { status: 200 };
  }

  let session: Stripe.Checkout.Session;
  try {
    session = await input.stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    return { status: 500 };
  }

  return applyEvent(session, event.id, input.sendEmail);
}

export function paidCatalogFile(session: Stripe.Checkout.Session) {
  const file = getCatalogFile(session.metadata?.file_id ?? "");
  const amountOk = session.amount_total === UNIT_AMOUNT && session.currency === CURRENCY;
  if (session.payment_status !== "paid" || !amountOk || !file) {
    return null;
  }
  return file;
}
