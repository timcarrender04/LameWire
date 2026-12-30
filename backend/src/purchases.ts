import { db } from "../prisma/db";

export function normalizePurchaseEmail(email: string | null): string | null {
  return email?.trim().toLowerCase() || null;
}

// Call only from the server's verified account callback. Never accept a
// verification flag or an account ID from a purchase-history request.
export async function linkGuestPurchases(account: {
  userId: string;
  email: string;
  emailVerified: boolean;
}) {
  const email = normalizePurchaseEmail(account.email);
  if (account.emailVerified !== true || !email || !account.userId.trim()) return 0;

  return db.orm.public.Purchase.where({ guestEmail: email, userId: null })
    .updateAndCount({ userId: account.userId, guestEmail: null });
}

export async function listPurchases(userId: string) {
  const rows = await db.orm.public.Purchase.where({ userId }).all();
  // Stripe session IDs grant download access and must stay private.
  return rows
    .sort((a, b) => b.purchasedAt.getTime() - a.purchasedAt.getTime())
    .map(({ orderId, fileIds, amount, currency, purchasedAt }) => ({
      orderId, fileIds, amount, currency, purchasedAt,
    }));
}
