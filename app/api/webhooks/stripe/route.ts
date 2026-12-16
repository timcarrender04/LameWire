import { processWebhook } from "@/lib/fulfillment";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return Response.json({ error: "Webhook secret is not configured" }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "Missing signature" }, { status: 400 });
  }

  try {
    const rawBody = await request.text();
    const result = await processWebhook({
      rawBody,
      signature,
      webhookSecret,
      stripe: getStripe(),
    });
    return new Response(null, { status: result.status });
  } catch {
    return new Response(null, { status: 500 });
  }
}
