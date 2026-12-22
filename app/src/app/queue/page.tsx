"use client";

import { use } from "react";
import { CancelledCheckoutNotice } from "./cancelled-checkout-notice";

import { Button, Card } from "@heroui/react";
import { BuyButton } from "../buy-button";
import { useDownloadQueue } from "@/context/DownloadQueueContext";

export default function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ cancelled?: string | string[] }>;
}) {
  const { cancelled } = use(searchParams);
  const { queue, removeFromQueue, clearQueue, total } = useDownloadQueue();

  const fileIds = queue.map((file) => file.id);

  return (
    <main className="store">
      <p className="store-kicker">Transfers</p>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
          flexWrap: "wrap",
        }}
      >
        <h1 id="queue-heading" tabIndex={-1}>Queue ({queue.length})</h1>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "1rem" }}>
          <p className="store-price" style={{ margin: 0 }}>
            Total: ${total}
          </p>
          {queue.length > 0 && (
            <>
              <BuyButton key={fileIds.join(",")} fileIds={fileIds} label="Checkout with Stripe" />
              <Button variant="danger" onPress={clearQueue}>
                Clear All
              </Button>
            </>
          )}
        </div>
      </div>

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
                    {file.category} · {file.creator} · $0.99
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
