"use client";

import Image from "next/image";
import { Button, Card } from "@heroui/react";
import { BuyButton } from "./buy-button";
import { useDownloadQueue } from "@/context/DownloadQueueContext";
import type { CatalogFile } from "@/shared/catalog";

function priceLabel(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function Catalog({ files }: { files: CatalogFile[] }) {
  const { addToQueue, isInQueue } = useDownloadQueue();

  return (
    <ul className="store-grid">
      {files.map((file) => {
        const queued = isInQueue(file.id);

        return (
          <li key={file.id}>
            <Card>
              <Image
                src={file.thumbnail}
                alt=""
                width={640}
                height={480}
                className="store-thumb"
              />
              <Card.Header>
                <Card.Title>{file.title}</Card.Title>
                <Card.Description>
                  {file.category} · {file.creator}
                </Card.Description>
              </Card.Header>
              <Card.Content>
                <p className="store-price">{priceLabel(file.priceCents)}</p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <Button
                    variant={queued ? "secondary" : "primary"}
                    onPress={() => addToQueue(file)}
                  >
                    {queued ? "In Queue" : "Add to Queue"}
                  </Button>
                  <BuyButton fileIds={[file.id]} label={`Buy for ${priceLabel(file.priceCents)}`} />
                </div>
              </Card.Content>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
