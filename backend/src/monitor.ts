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
  const normalized = userId?.trim();
  if (!normalized) return false;
  const configured = process.env.ADMIN_USER_IDS ?? "";
  const admins = new Set(
    configured
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  return admins.has(normalized);
}

function getOrderFileIds(rawFileId: string): Array<string> {
  return rawFileId
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export async function getLiveStoreStats(now: Date = new Date()): Promise<LiveStoreStats> {
  const paidOrders = await db.orm.public.Order.where({ status: "paid" }).all();

  const startOfTodayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  let filesSoldToday = 0;
  let revenueTodayCents = 0;
  const countsByFile = new Map<string, { salesCount: number; revenueCents: number }>();

  for (const order of paidOrders) {
    const fileIds = getOrderFileIds(order.fileId);
    if (fileIds.length === 0) continue;

    const orderAmount = Number.isFinite(order.amount) ? order.amount : 0;
    const createdMs = new Date(String(order.createdAt)).getTime();
    if (Number.isFinite(createdMs) && createdMs >= startOfTodayUtcMs) {
      filesSoldToday += fileIds.length;
      revenueTodayCents += orderAmount;
    }

    const perFileRevenue =
      fileIds.length === 1 ? orderAmount : Math.round(orderAmount / fileIds.length);
    for (const fileId of fileIds) {
      const current = countsByFile.get(fileId) ?? { salesCount: 0, revenueCents: 0 };
      current.salesCount += 1;
      current.revenueCents += perFileRevenue;
      countsByFile.set(fileId, current);
    }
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
    updatedAt: now.toISOString(),
  };
}
