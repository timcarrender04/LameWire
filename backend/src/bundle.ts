import type Stripe from "stripe";
import { CURRENCY } from "../../app/src/shared/catalog";

// Reuse a single fixed-amount Stripe coupon across sessions in this account.
// Concurrent first checkouts use the same creation parameters and retry key.
export async function bundleCoupon(stripe: Stripe, savings: number) {
  const id = `lamewire-five-${CURRENCY}-${savings}`;
  let coupon;
  try {
    coupon = await stripe.coupons.retrieve(id);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "resource_missing")) {
      throw error;
    }
    coupon = await stripe.coupons.create({
      id,
      name: "LameWire five-file bundle",
      currency: CURRENCY,
      amount_off: savings,
      duration: "once",
    }, { idempotencyKey: id });
  }
  if (!coupon.valid || coupon.currency !== CURRENCY || coupon.amount_off !== savings ||
      coupon.applies_to?.products.length) {
    throw new Error("Unexpected bundle coupon configuration");
  }
  return coupon.id;
}
