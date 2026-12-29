import seed from "./catalog.json" with { type: "json" };

export const categories = [
  "Desk",
  "Hardware",
  "Home",
  "Cable Management",
  "Workshop",
] as const;

export type CatalogItem = Readonly<{
  id: string;
  title: string;
  creator: string;
  category: (typeof categories)[number];
  priceCents: number;
  /** Relative to the repository root. Only thumbnails are public assets. */
  filePath: string;
  sizeBytes: number;
  thumbnail: string;
  license: string;
  sourceUrl: string;
}>;

const catalog = seed.map((item): CatalogItem => {
  const category = categories.find((name) => name === item.category);
  if (!category) throw new Error(`Unknown category for ${item.id}: ${item.category}`);
  return Object.freeze({ ...item, category });
});

export function getCatalog(): CatalogItem[] {
  return [...catalog];
}
