// The orders the corrected-day rule drops (data/orders/DEFECTS.md DQ-4; sql/source-target-reconciliation/030).
// tests/component/fix-site.test.tsx derives the same keys from the captured source.
export const EXCLUDED_BY_CORRECTION: readonly string[] = ["ord_4830", "ord_4851", "ord_4872", "ord_4893", "ord_4914", "ord_4935"];

type Lost = { order_id: string | number };

/** True when the missing rows are those orders, all of them and no other. */
export const onlyExcluded = (missing: Lost[]) =>
  missing.length === EXCLUDED_BY_CORRECTION.length && EXCLUDED_BY_CORRECTION.every((id) => missing.some((r) => r.order_id === id));
