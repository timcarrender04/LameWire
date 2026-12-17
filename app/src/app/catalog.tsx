"use client";

import { Card } from "@heroui/react";
import { BuyButton } from "./buy-button";
import type { CatalogFile } from "@/shared/catalog";

export function Catalog({ files }: { files: CatalogFile[] }) {
  return (
    <ul className="store-grid">
      {files.map((file) => (
        <li key={file.id}>
          <Card>
            <Card.Header>
              <Card.Title>{file.name}</Card.Title>
              <Card.Description>{file.description}</Card.Description>
            </Card.Header>
            <Card.Content>
              <p className="store-price">$0.99</p>
              <BuyButton fileId={file.id} />
            </Card.Content>
          </Card>
        </li>
      ))}
    </ul>
  );
}
