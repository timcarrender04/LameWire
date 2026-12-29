# Checkout cancellation — issue #14

New Checkout sessions return to `/queue?cancelled=true`. Sessions created with
the old `/checkout/cancelled` URL still work: that route redirects to the queue.
The queue announces a dismissible notice through a polite live region. Dismissal
removes only the `cancelled` query parameter and moves keyboard focus to the
queue heading. Other query parameters and the URL fragment are preserved.

The notice never reads or writes queue storage and never calls the payment API.
It creates no order or purchase. Existing checkout logic creates a **pending**
order before contacting Stripe for retry safety; returning via the cancel URL
does not delete that attempt or mark it paid. Only verified payment can unlock
a download. The cancel URL itself is not evidence of payment or nonpayment.

## Integration dependencies

The queue UI is currently a placeholder. Visible cart contents and a full
cancel-and-retry flow need the cart implementation from issue #7. Do not mark
that end-to-end check complete until the cart lands and a Stripe test checkout
has been canceled. No live Stripe credentials are needed for the notice itself.

## Validation

- Production build and backend TypeScript check passed.
- All nine checkout/webhook tests passed against the local test database,
  including the Checkout request's new cancel URL.
- Chromium checks passed at 1280px and 375px: notice/live-region markup,
  keyboard dismissal and focus, URL cleanup preserving other parameters and
  fragments, storage preservation, and no horizontal overflow.
- Reload after dismissal kept the notice hidden. The old cancellation URL
  redirected correctly. The ordinary queue showed no notice.
- No browser errors or payment requests occurred during those checks.

Still pending: an actual screen-reader announcement check, a Stripe test-mode
cancel-and-retry purchase with the completed cart, and teammate review. The
class-wide `/docs/qa-checklist.md` is not present on this base commit.
