import type { SplitQuality } from "@/api/types";

export const missingFields = {
  missing_amount: "Amount",
  missing_product: "Product code",
  missing_device: "Device type",
  missing_payer_domain: "Payer domain",
} as const;

export function summarizeQuality(rows: SplitQuality[]) {
  const sum = (key: Exclude<keyof SplitQuality, "split">) => rows.reduce((total, row) => total + row[key], 0);
  const count = sum("transactions");
  const matched = sum("identity_matches");
  return {
    count, matched, coverage: count ? matched / count : null,
    labeled: sum("labeled"), duplicates: sum("duplicate_ids"),
    missing: (Object.keys(missingFields) as (keyof typeof missingFields)[]).map((key) => ({
      name: missingFields[key], count: sum(key), fraction: count ? sum(key) / count : null,
    })).sort((a, b) => b.count - a.count),
  };
}
