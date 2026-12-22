"use client";

import { createContext, useCallback, useContext, useState, useEffect, type ReactNode } from "react";
import type { CatalogFile } from "@/shared/catalog";

const STORAGE_KEY = "lamewire_download_queue";
const PRICE_PER_FILE = 0.99;

type DownloadQueueContextValue = {
    queue: CatalogFile[];
    addToQueue: (file: CatalogFile) => void;
    removeFromQueue: (id: string) => void;
    clearQueue: () => void;
    removePurchased: (ids: string[]) => void;
    isHydrated: boolean;
    isInQueue: (id: string) => boolean;
    total: string;
};

const DownloadQueueContext = createContext<DownloadQueueContextValue | undefined>(undefined);

export function DownloadQueueProvider({ children }: { children: ReactNode }) {
    const [queue, setQueue] = useState<CatalogFile[]>([]);
    const [isHydrated, setIsHydrated] = useState(false);

    // Load saved queue from localStorage on client mount
    useEffect(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                setQueue(JSON.parse(saved));
            }
        } catch {
            // Ignore storage read errors
        } finally {
            setIsHydrated(true);
        }
    }, []);

    // Persist changes to localStorage after initial hydration
    useEffect(() => {
        if (!isHydrated) return;
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
        } catch {
            // Ignore storage write errors
        }
    }, [queue, isHydrated]);

    const addToQueue = (file: CatalogFile) => {
        setQueue((prev) => {
            if (prev.some((item) => item.id === file.id)) {
                return prev; // Prevent duplicates
            }
            return [...prev, file];
        });
    };

    const removeFromQueue = (id: string) => {
        setQueue((prev) => prev.filter((item) => item.id !== id));
    };

    const removePurchased = useCallback((ids: string[]) => {
        setQueue((prev) => prev.filter((file) => !ids.includes(file.id)));
    }, []);

    const clearQueue = () => {
        setQueue([]);
    };

    const isInQueue = (id: string) => {
        return queue.some((item) => item.id === id);
    };

    const total = (queue.length * PRICE_PER_FILE).toFixed(2);

    return (
        <DownloadQueueContext.Provider
            value={{ queue, removePurchased, isHydrated, addToQueue, removeFromQueue, clearQueue, isInQueue, total }}
        >
            {children}
        </DownloadQueueContext.Provider>
    );
}

export function useDownloadQueue() {
    const context = useContext(DownloadQueueContext);
    if (!context) {
        throw new Error("useDownloadQueue must be used within a DownloadQueueProvider");
    }
    return context;
}
