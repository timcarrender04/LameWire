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
"use client";

import { Button, Card } from "@heroui/react";
import { useDownloadQueue } from "@/context/DownloadQueueContext";

export default function QueuePage() {
  const { queue, removeFromQueue, clearQueue, total } = useDownloadQueue();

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
        <h1>Queue ({queue.length})</h1>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <p className="store-price" style={{ margin: 0 }}>
            Total: ${total}
          </p>
          {queue.length > 0 && (
            <Button variant="danger" onPress={clearQueue}>
              Clear All
            </Button>
          )}
        </div>
      </div>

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
