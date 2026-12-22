"use client";

import { useEffect } from "react";
import { useDownloadQueue } from "@/context/DownloadQueueContext";

export function ClearQueueOnSuccess({ fileIds }: { fileIds: string[] }) {
  const { isHydrated, removePurchased } = useDownloadQueue();
  useEffect(() => {
    if (isHydrated) removePurchased(fileIds);
  }, [fileIds, isHydrated, removePurchased]);
  return null;
}
