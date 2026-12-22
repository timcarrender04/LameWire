import { Hono } from "hono";
import { cors } from "hono/cors";
import { CheckoutError, createCheckout } from "./checkout";
import { paidCatalogFiles, processWebhook, syncOrderFromSession } from "./fulfillment";
import { getStripe } from "./stripe";
import { isDemoMode } from "./env";
import { readCatalogStl } from "./stl";

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]+$/;

function frontendOrigin(): string {
  return process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";
}

const checkoutCors = cors({
  origin: frontendOrigin(),
  allowMethods: ["POST", "OPTIONS"],
  allowHeaders: ["Content-Type"],
});

export const app = new Hono();

app.use("*", async (c, next) => {
  if (isDemoMode() && c.req.method !== "OPTIONS") {
    return c.json({ error: "Payments and paid downloads are disabled in demo mode" }, 503);
  }
  await next();
});

app.options("/checkout", checkoutCors);

app.post("/checkout", checkoutCors, async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body.requestKey !== "string" ||
      (body.fileId !== undefined && body.fileIds !== undefined)) {
    return c.json({ error: "Invalid request" }, 400);
  }
  const fileIds = body.fileIds ?? [body.fileId];
  if (!Array.isArray(fileIds) || !fileIds.every((id) => typeof id === "string")) {
    return c.json({ error: "Invalid queue" }, 400);
  }

  try {
    const result = await createCheckout({
      fileIds,
      requestKey: body.requestKey,
      origin: frontendOrigin(),
      stripe: getStripe(),
    });
    return c.json({ url: result.url });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return c.json({ error: error.message }, 400);
    }
    console.error("Checkout failed:", error instanceof Error ? error.message : "unknown error");
    return c.json({ error: "Checkout failed" }, 500);
  }
});

app.get("/checkout/sessions/:sessionId", async (c) => {
  const sessionId = c.req.param("sessionId");
  if (!SESSION_ID.test(sessionId)) {
    return c.json({ error: "Payment not found" }, 404);
  }

  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    await syncOrderFromSession(session);
    const files = (await paidCatalogFiles(session)).map(({ id, name }) => ({ id, name }));
    return c.json({
      paymentStatus: session.payment_status ?? "unpaid",
      files,
      file: files.length === 1 ? files[0] : null,
    });
  } catch {
    return c.json({ error: "Payment not found" }, 404);
  }
});

app.get("/download/:sessionId", async (c) => {
  const sessionId = c.req.param("sessionId");
  if (!SESSION_ID.test(sessionId)) {
    return c.text("Payment not found", 404);
  }

  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    await syncOrderFromSession(session);
    const files = await paidCatalogFiles(session);
    const wanted = c.req.query("fileId");
    const file = !wanted && files.length === 1 ? files[0] : files.find((f) => f.id === wanted);
    if (!file) {
      return c.text("Payment not confirmed", 403);
    }
    const body = readCatalogStl(file.filePath);
    return c.body(new Uint8Array(body), 200, {
      "Content-Type": "model/stl",
      "Content-Disposition": `attachment; filename="${file.id}.stl"`,
      "Cache-Control": "private, no-store",
    });
  } catch {
    return c.text("Payment not found", 404);
  }
});

app.post("/webhooks/stripe", async (c) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return c.json({ error: "Webhook secret is not configured" }, 500);
  }

  const signature = c.req.header("stripe-signature");
  if (!signature) {
    return c.json({ error: "Missing signature" }, 400);
  }

  try {
    const rawBody = await c.req.text();
    const result = await processWebhook({
      rawBody,
      signature,
      webhookSecret,
      stripe: getStripe(),
    });
    return c.body(null, result.status);
  } catch {
    return c.body(null, 500);
  }
});
