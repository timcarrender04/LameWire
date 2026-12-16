"use client";

import { useState } from "react";
import { Button } from "@heroui/react";
import { startCheckout } from "./checkout/actions";

export function BuyButton({ fileId }: { fileId: string }) {
  const [requestKey] = useState(() => crypto.randomUUID());

  return (
    <form action={startCheckout}>
      <input type="hidden" name="fileId" value={fileId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <Button type="submit" variant="primary">
        Buy for $0.99
      </Button>
    </form>
  );
}
