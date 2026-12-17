export const UNIT_AMOUNT = 99;
export const CURRENCY = "usd" as const;

/** Stable label for this Checkout flow in the Stripe Dashboard. */
export const INTEGRATION_IDENTIFIER = "lamewire_stl_checkout_q7n4w8kd";

export type CatalogFile = {
  id: string;
  name: string;
  description: string;
};

export const catalog: CatalogFile[] = [
  {
    id: "calibration-cube",
    name: "Calibration cube",
    description: "20mm cube for checking first-layer height.",
  },
  {
    id: "cable-clip",
    name: "Desk cable clip",
    description: "Holds a USB cable along the edge of a desk.",
  },
  {
    id: "bench-hook",
    name: "Bench hook",
    description: "Small hook for hanging a tool on a pegboard.",
  },
];

export function getCatalogFile(id: string): CatalogFile | undefined {
  return catalog.find((file) => file.id === id);
}
