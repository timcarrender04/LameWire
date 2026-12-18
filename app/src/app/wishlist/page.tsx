"use client";

import Link from "next/link";
import { catalog } from "@/shared/catalog";
import { useFavorites } from "@/context/FavoritesContext";
import { Catalog } from "../catalog";

export default function WishlistPage() {
  const { user, favoriteIds, loading } = useFavorites();
  const savedFiles = catalog.filter((file) => favoriteIds.has(file.id));

  return (
    <main className="store">
      <p className="store-kicker">Saved files</p>
      <h1>Wishlist</h1>
      <p className="store-lead">
        Your saved STL prints. Click any heart to add or remove items from your wishlist.
      </p>

      {!user ? (
        <p>Sign in as the demo user in the top bar to view your wishlist.</p>
      ) : loading ? (
        <p>Loading wishlist…</p>
      ) : savedFiles.length === 0 ? (
        <p>
          Your wishlist is empty. Browse the <Link href="/">Catalog</Link> and click a heart to save an item.
        </p>
      ) : (
        <Catalog files={savedFiles} />
      )}
    </main>
  );
}
