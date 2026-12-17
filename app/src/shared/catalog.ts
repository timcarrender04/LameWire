import seed from "../../../data/catalog.json";

export const UNIT_AMOUNT = 99;
export const CURRENCY = "usd" as const;

/** Stable label for this Checkout flow in the Stripe Dashboard. */
export const INTEGRATION_IDENTIFIER = "lamewire_stl_checkout_q7n4w8kd";

export const categories = [
  "Desk",
  "Hardware",
  "Home",
  "Cable Management",
  "Workshop",
] as const;

export type CatalogCategory = (typeof categories)[number];

export type CatalogFile = {
  id: string;
  /** Product name used by Checkout and the download page. */
  name: string;
  description: string;
  title: string;
  creator: string;
  category: CatalogCategory;
  priceCents: number;
  /** Relative to the repository root. STL bytes stay private. */
  filePath: string;
  sizeBytes: number;
  thumbnail: string;
  license: string;
  sourceUrl: string;
};

function categoryFor(id: string, value: string): CatalogCategory {
  const category = categories.find((name) => name === value);
  if (!category) {
    throw new Error(`Unknown category for ${id}: ${value}`);
  }
  return category;
}

export const catalog: CatalogFile[] = seed.map((item) => {
  const category = categoryFor(item.id, item.category);
  return {
    id: item.id,
    name: item.title,
    description: `${category} by ${item.creator}`,
    title: item.title,
    creator: item.creator,
    category,
    priceCents: item.priceCents,
    filePath: item.filePath,
    sizeBytes: item.sizeBytes,
    thumbnail: item.thumbnail,
    license: item.license,
    sourceUrl: item.sourceUrl,
  };
});

export function getCatalogFile(id: string): CatalogFile | undefined {
  return catalog.find((file) => file.id === id);
}
