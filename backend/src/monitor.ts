import { db } from "../prisma/db";
import { getCatalogFile } from "../../app/src/shared/catalog";

export type TopDownloadItem = {
  fileId: string;
  title: string;
  category: string;
  salesCount: number;
  revenueCents: number;
};

export type LiveStoreStats = {
  filesSoldToday: number;
  revenueTodayCents: number;
  topDownloads: Array<TopDownloadItem>;
  updatedAt: string;
};

export function isAdminUser(userId: string | null): boolean {
  if (!userId) return false;
  const configured = process.env.ADMIN_USER_IDS ?? "user_admin_1";
  const admins = new Set(
    configured
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  return admins.has(userId);
}

export async function getLiveStoreStats(): Promise<LiveStoreStats> {
  const paidOrders = await db.orm.public.Order.where({ status: "paid" }).all();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  let filesSoldToday = 0;
  let revenueTodayCents = 0;
  const countsByFile = new Map<string, { salesCount: number; revenueCents: number }>();

  for (const order of paidOrders) {
    const created = new Date(order.createdAt);
    if (created >= startOfToday) {
      filesSoldToday += 1;
      revenueTodayCents += order.amount;
    }

    const current = countsByFile.get(order.fileId) ?? { salesCount: 0, revenueCents: 0 };
    current.salesCount += 1;
    current.revenueCents += order.amount;
    countsByFile.set(order.fileId, current);
  }

  const topDownloads: Array<TopDownloadItem> = Array.from(countsByFile.entries())
    .map(([fileId, stats]) => {
      const meta = getCatalogFile(fileId);
      return {
        fileId,
        title: meta?.title ?? fileId,
        category: meta?.category ?? "Catalog",
        salesCount: stats.salesCount,
        revenueCents: stats.revenueCents,
      };
    })
    .sort((a, b) => b.salesCount - a.salesCount || b.revenueCents - a.revenueCents)
    .slice(0, 5);

  return {
    filesSoldToday,
    revenueTodayCents,
    topDownloads,
    updatedAt: new Date().toISOString(),
  };
}
