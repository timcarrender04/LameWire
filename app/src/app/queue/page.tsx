"use client";

import { Button, Card } from "@heroui/react";
import { use } from "react";
import { useDownloadQueue } from "@/context/DownloadQueueContext";
import { UNIT_AMOUNT } from "@/shared/catalog";
import { BUNDLE_FILE_COUNT, BUNDLE_TOTAL, queuePrice } from "@/shared/pricing";
import { BuyButton } from "../buy-button";
import { CancelledCheckoutNotice } from "./cancelled-checkout-notice";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ cancelled?: string | string[] }>;
}) {
  const { cancelled } = use(searchParams);
  const { queue, removeFromQueue, clearQueue } = useDownloadQueue();

  const { subtotal, total, savings } = queuePrice(queue.length);
  const fileIds = queue.map((file) => file.id);

  return (
    <main className="store">
      <p className="store-kicker">Transfers</p>
      <h1 id="queue-heading" tabIndex={-1}>Queue ({queue.length})</h1>
      <section className="queue-summary" aria-label="Order summary">
        <div aria-live="polite">
          {savings > 0 ? (
            <p className="queue-savings">
              Five-file bundle · Save {savings}¢
            </p>
          ) : (
            <p className="store-note">
              Exactly {BUNDLE_FILE_COUNT} files for {dollars(BUNDLE_TOTAL)} · Otherwise {dollars(UNIT_AMOUNT)} each
            </p>
          )}
          <p className="queue-total">
            Total {savings > 0 && <s>{dollars(subtotal)}</s>} <strong>{dollars(total)}</strong>
          </p>
        </div>
        {queue.length > 0 && (
          <div className="queue-actions">
            <BuyButton key={fileIds.join(",")} fileIds={fileIds} label="Checkout with Stripe" />
            <Button variant="danger" onPress={clearQueue}>
              Clear All
            </Button>
          </div>
        )}
      </section>

      <CancelledCheckoutNotice cancelled={cancelled === "true"} />
      {queue.length === 0 ? (
        <p className="store-lead">No files are waiting to download.</p>
      ) : (
        <ul className="store-grid" style={{ marginTop: "1.5rem" }}>
          {queue.map((file) => (
            <li key={file.id}>
              <Card>
                <Card.Header>
                  <Card.Title>{file.title}</Card.Title>
                  <Card.Description>
                    {file.category} · {file.creator} · {dollars(UNIT_AMOUNT)}
                  </Card.Description>
                </Card.Header>
                <Card.Content>
                  <Button
                    variant="secondary"
                    onPress={() => removeFromQueue(file.id)}
                  >
                    Remove
                  </Button>
                </Card.Content>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
