import { UNIT_AMOUNT } from "./catalog";

export const BUNDLE_FILE_COUNT = 5;
export const BUNDLE_TOTAL = 399;

// The bundle applies once, only when the entire queue has exactly five files.
export function queuePrice(count: number) {
  const subtotal = count * UNIT_AMOUNT;
  const total = count === BUNDLE_FILE_COUNT ? BUNDLE_TOTAL : subtotal;
  return { subtotal, total, savings: subtotal - total };
}
