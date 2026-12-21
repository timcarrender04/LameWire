import { CancelledCheckoutNotice } from "./cancelled-checkout-notice";

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ cancelled?: string | string[] }>;
}) {
  const params = await searchParams;
  return (
    <main className="store">
      <p className="store-kicker">Transfers</p>
      <h1 id="queue-heading" tabIndex={-1}>Queue</h1>
      <CancelledCheckoutNotice cancelled={params.cancelled === "true"} />
      <p className="store-lead">No files are waiting to download.</p>
    </main>
  );
}
