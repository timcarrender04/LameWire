"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function CancelledCheckoutNotice({ cancelled }: { cancelled: boolean }) {
  const [visible, setVisible] = useState(false);
  const router = useRouter();

  // Populate an already-mounted live region so assistive technology announces it.
  useEffect(() => setVisible(cancelled), [cancelled]);

  function dismiss() {
    setVisible(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("cancelled");
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
    document.getElementById("queue-heading")?.focus();
  }

  return (
    <div className={visible ? "checkout-cancel-notice" : undefined}>
      <p role="status" aria-live="polite" aria-atomic="true">
        {visible ? "Checkout canceled. You weren’t charged. Your queue is unchanged, so you can try again whenever you’re ready." : null}
      </p>
      {visible ? (
        <button className="checkout-cancel-dismiss" type="button" onClick={dismiss}>
          Dismiss notice
        </button>
      ) : null}
    </div>
  );
}
