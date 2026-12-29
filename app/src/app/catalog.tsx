"use client";

import Image from "next/image";
import { Button, Card } from "@heroui/react";
import { BuyButton } from "./buy-button";
import { useDownloadQueue } from "@/context/DownloadQueueContext";
import { useFavorites } from "@/context/FavoritesContext";
import type { CatalogFile } from "@/shared/catalog";

function priceLabel(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function Catalog({ files }: { files: CatalogFile[] }) {
  const { addToQueue, isInQueue } = useDownloadQueue();
  const { user, isFavorite, toggleFavorite } = useFavorites();

  return (
    <ul className="store-grid">
      {files.map((file) => {
        const queued = isInQueue(file.id);
        const favorited = isFavorite(file.id);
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
                <p style={{ marginBottom: "0.75rem", fontWeight: 600 }}>
                  {priceLabel(file.priceCents)}
                </p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                  <Button
                    variant={queued ? "secondary" : "primary"}
                    onPress={() => addToQueue(file)}
                  >
                    {queued ? "In Queue" : "Add to Queue"}
                  </Button>
                  <BuyButton fileIds={[file.id]} label={`Buy for ${priceLabel(file.priceCents)}`} />
                  <button
                    type="button"
                    aria-pressed={favorited}
                    aria-label={
                      favorited
                        ? `Remove ${file.title} from wishlist`
                        : `Save ${file.title} to wishlist`
                    }
                    disabled={!user}
                    onClick={() => void toggleFavorite(file.id)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: "2.5rem",
                      minHeight: "2.5rem",
                      padding: "0.4rem 0.65rem",
                      borderRadius: "0.5rem",
                      border: "1px solid currentColor",
                      background: favorited ? "rgba(244, 63, 94, 0.16)" : "transparent",
                      color: favorited ? "#fb7185" : "inherit",
                      cursor: user ? "pointer" : "not-allowed",
                      fontSize: "1.15rem",
                    }}
                  >
                    <span aria-hidden="true">{favorited ? "♥" : "♡"}</span>
                  </button>
                </div>
              </Card.Content>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
