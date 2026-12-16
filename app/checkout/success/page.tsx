import Link from "next/link";
import { paidCatalogFile, syncOrderFromSession } from "@/lib/fulfillment";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  if (!sessionId || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    return (
      <main className="store">
        <h1>Checkout not found</h1>
        <p>This page needs a checkout session from Stripe.</p>
        <Link className="store-back" href="/">
          Back to the catalog
        </Link>
      </main>
    );
  }

  let file: ReturnType<typeof paidCatalogFile> = null;
  let paymentStatus = "unpaid";
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    paymentStatus = session.payment_status ?? "unpaid";
    await syncOrderFromSession(session);
    file = paidCatalogFile(session);
  } catch {
    return (
      <main className="store">
        <h1>Checkout not found</h1>
        <p>Stripe could not confirm this session.</p>
        <Link className="store-back" href="/">
          Back to the catalog
        </Link>
      </main>
    );
  }

  return (
    <main className="store">
      <h1>{file ? "Payment confirmed" : "Payment not confirmed yet"}</h1>
      {file ? (
        <>
          <p>
            Stripe reports this checkout as paid. {file.name} is ready to download.
          </p>
          <p>
            <a href={`/download/${sessionId}`}>{file.name}.stl</a>
          </p>
        </>
      ) : (
        <p>
          Stripe currently reports this checkout as {paymentStatus}. The file stays locked
          until the payment is paid. Refresh this page if you just finished paying.
        </p>
      )}
      <Link className="store-back" href="/">
        Back to the catalog
      </Link>
    </main>
  );
}
