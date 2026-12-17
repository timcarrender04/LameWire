import Link from "next/link";
import { ClearQueueOnSuccess } from "./clear-queue";

export const dynamic = "force-dynamic";

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]+$/;

type SessionStatus = {
  paymentStatus: string;
  file: { id: string; name: string } | null;
};

function missingCheckout() {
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

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  const apiUrl = process.env.API_URL;
  const publicApiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!sessionId || !SESSION_ID.test(sessionId) || !apiUrl || !publicApiUrl) {
    return missingCheckout();
  }

  let status: SessionStatus;
  try {
    const response = await fetch(`${apiUrl}/checkout/sessions/${sessionId}`, {
      cache: "no-store",
    });
    if (!response.ok) {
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
    status = (await response.json()) as SessionStatus;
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

  const file = status.file;
  const isPaid = status.paymentStatus === "paid" && Boolean(file);

  return (
    <main className="store">
      <h1>{isPaid ? "Payment confirmed" : "Payment not confirmed yet"}</h1>
      {isPaid && file ? (
        <>
          <ClearQueueOnSuccess />
          <p>Stripe reports this checkout as paid. {file.name} is ready to download.</p>
          <p>
            <a href={`${publicApiUrl}/download/${sessionId}`}>{file.name}.stl</a>
          </p>
        </>
      ) : (
        <p>
          Stripe currently reports this checkout as {status.paymentStatus}. The file stays locked
          until the payment is paid. Refresh this page if you just finished paying.
        </p>
      )}
      <Link className="store-back" href="/">
        Back to the catalog
      </Link>
    </main>
  );
}
