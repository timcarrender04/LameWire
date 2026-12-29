"use client";

import { useState } from "react";
import { Button } from "@heroui/react";

export function BuyButton({ fileIds, label }: { fileIds: string[]; label: string }) {
  const [requestKey] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFailed(false);

    setPending(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileIds, requestKey }),
      });
      if (!response.ok) throw new Error("Checkout failed");
      const body = (await response.json()) as { url?: string };
      if (!body.url) throw new Error("Missing checkout URL");
      window.location.href = body.url;
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Button type="submit" variant="primary" isDisabled={pending}>
        {pending ? "Opening Stripe…" : label}
      </Button>
      {failed && <p role="alert">Couldn’t start checkout. Please try again.</p>}
    </form>
  );
}
