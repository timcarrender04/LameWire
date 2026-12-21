"use client";

import { useEffect } from "react";
import { useDownloadQueue } from "@/context/DownloadQueueContext";

export function ClearQueueOnSuccess() {
    const { clearQueue } = useDownloadQueue();

    useEffect(() => {
        clearQueue();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return null;
}
