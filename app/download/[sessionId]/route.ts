import { paidCatalogFile, syncOrderFromSession } from "@/lib/fulfillment";
import { stlFor } from "@/lib/stl";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await context.params;
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    return new Response("Payment not found", { status: 404 });
  }

  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    await syncOrderFromSession(session);
    const file = paidCatalogFile(session);
    if (!file) {
      return new Response("Payment not confirmed", { status: 403 });
    }
    const body = stlFor(file.name);
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: {
        "Content-Type": "model/stl",
        "Content-Disposition": `attachment; filename="${file.id}.stl"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Payment not found", { status: 404 });
  }
}
