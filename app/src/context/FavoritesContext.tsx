"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type AppUser = {
    id: string;
    email: string;
    role?: "member" | "admin";
};

type FavoritesContextValue = {
    user: AppUser | null;
    isAdmin: boolean;
    signInAsDemoUser: () => void;
    signInAsAdmin: () => void;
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
    const [user, setUser] = useState<AppUser | null>({
        id: "user_demo_1",
        email: "maker@lamewire.local",
        role: "member",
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
            .catch(() => {})
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [user]);

    const signInAsDemoUser = useCallback(() => {
        const next: AppUser = {
            id: "user_demo_1",
            email: "maker@lamewire.local",
            role: "member",
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setUser(next);
    }, []);

    const signInAsAdmin = useCallback(() => {
        const next: AppUser = {
            id: "user_admin_1",
            email: "admin@lamewire.local",
            role: "admin",
        };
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
            if (!user) return;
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

    const isAdmin = user?.role === "admin" || user?.id === "user_admin_1";

    return (
        <FavoritesContext.Provider
            value={{
                user,
                isAdmin,
                signInAsDemoUser,
                signInAsAdmin,
                signOut,
                favoriteIds,
                isFavorite,
                toggleFavorite,
                loading,
            }}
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
