"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

type FavoritesContextValue = {
    user: { id: string; email: string } | null;
    signInAsDemoUser: (email?: string) => void;
    signOut: () => void;
    favoriteIds: Set<string>;
    isFavorite: (fileId: string) => boolean;
    toggleFavorite: (fileId: string) => Promise<void>;
    loading: boolean;
};

const FavoritesContext = createContext<FavoritesContextValue | undefined>(undefined);

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/+$/, "");
const STORAGE_KEY = "lamewire.user";

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<{ id: string; email: string } | null>({
        id: "user_demo_1",
        email: "maker@lamewire.local",
    });
    const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
            try {
                setUser(JSON.parse(saved));
            } catch {
                window.localStorage.removeItem(STORAGE_KEY);
            }
        }
    }, []);

    useEffect(() => {
        if (!user) {
            setFavoriteIds(new Set());
            setLoading(false);
            return;
        }

        let cancelled = false;
        setLoading(true);
        fetch(`${API_URL}/favorites`, {
            headers: { "x-user-id": user.id },
        })
            .then((res) => (res.ok ? res.json() : { fileIds: [] }))
            .then((data: { fileIds?: Array<string> }) => {
                if (!cancelled) {
                    setFavoriteIds(new Set(data.fileIds ?? []));
                }
            })
            .catch(() => { })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [user]);

    const signInAsDemoUser = useCallback((email = "maker@lamewire.local") => {
        const next = { id: `user_${email.toLowerCase().replace(/[^a-z0-9]/g, "_")}`, email };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setUser(next);
    }, []);

    const signOut = useCallback(() => {
        window.localStorage.removeItem(STORAGE_KEY);
        setUser(null);
    }, []);

    const isFavorite = useCallback(
        (fileId: string) => favoriteIds.has(fileId),
        [favoriteIds],
    );

    const toggleFavorite = useCallback(
        async (fileId: string) => {
            if (!user) {
                return;
            }
            const currentlyFavorited = favoriteIds.has(fileId);

            setFavoriteIds((prev) => {
                const next = new Set(prev);
                if (currentlyFavorited) {
                    next.delete(fileId);
                } else {
                    next.add(fileId);
                }
                return next;
            });

            try {
                const res = await fetch(`${API_URL}/favorites/${encodeURIComponent(fileId)}`, {
                    method: currentlyFavorited ? "DELETE" : "POST",
                    headers: { "x-user-id": user.id },
                });
                if (res.ok) {
                    const data: { fileIds?: Array<string> } = await res.json();
                    if (data.fileIds) {
                        setFavoriteIds(new Set(data.fileIds));
                    }
                }
            } catch {
                setFavoriteIds((prev) => {
                    const next = new Set(prev);
                    if (currentlyFavorited) {
                        next.add(fileId);
                    } else {
                        next.delete(fileId);
                    }
                    return next;
                });
            }
        },
        [user, favoriteIds],
    );

    return (
        <FavoritesContext.Provider
            value={{ user, signInAsDemoUser, signOut, favoriteIds, isFavorite, toggleFavorite, loading }}
        >
            {children}
        </FavoritesContext.Provider>
    );
}

export function useFavorites() {
    const ctx = useContext(FavoritesContext);
    if (!ctx) {
        throw new Error("useFavorites must be used within a FavoritesProvider");
    }
    return ctx;
}
