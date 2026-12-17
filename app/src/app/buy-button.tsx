"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";

export function BuyButton({ fileId }: { fileId: string }) {
  const [requestKey] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl) {
      router.push("/?error=checkout");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(`${apiUrl}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId, requestKey }),
      });
      if (!response.ok) {
        router.push("/?error=checkout");
        return;
      }
      const body = (await response.json()) as { url?: string };
      if (!body.url) {
        router.push("/?error=checkout");
        return;
      }
      window.location.href = body.url;
    } catch {
      router.push("/?error=checkout");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Button type="submit" variant="primary" isDisabled={pending}>
        Buy for $0.99
      </Button>
    </form>
  );
}
