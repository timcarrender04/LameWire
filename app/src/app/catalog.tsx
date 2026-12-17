"use client";

import Image from "next/image";
import { Card } from "@heroui/react";
import { BuyButton } from "./buy-button";
import type { CatalogFile } from "@/shared/catalog";

function priceLabel(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function Catalog({ files }: { files: CatalogFile[] }) {
  return (
    <ul className="store-grid">
      {files.map((file) => (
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
              <BuyButton fileId={file.id} />
            </Card.Content>
          </Card>
        </li>
      ))}
    </ul>
  );
}
