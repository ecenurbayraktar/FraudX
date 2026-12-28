import { describe, expect, it } from "vitest";
import type { SplitQuality } from "@/api/types";
import { summarizeQuality } from "./quality";

const train: SplitQuality = {
  split: "train", transactions: 10, identity_matches: 5, labeled: 10, duplicate_ids: 0,
  missing_amount: 0, missing_device: 5, missing_product: 1, missing_payer_domain: 0,
};
const test: SplitQuality = {
  ...train, split: "test", transactions: 90, identity_matches: 9, labeled: 0,
  missing_device: 80, missing_payer_domain: 15,
};

describe("warehouse coverage", () => {
  it("weights by transaction counts and excludes unlabeled rows from label totals", () => {
    const stats = summarizeQuality([train, test]);
    expect(stats.coverage).toBeCloseTo(0.14);
    expect(stats.count).toBe(100);
    expect(stats.labeled).toBe(10);
    expect(stats.missing[0]).toEqual({ name: "Device type", count: 85, fraction: 0.85 });
  });
  it("uses the selected split for both numerator and denominator", () => {
    expect(summarizeQuality([test])).toMatchObject({ coverage: 0.1, labeled: 0, count: 90 });
  });
  it("distinguishes unavailable coverage from zero matches", () => {
    expect(summarizeQuality([]).coverage).toBeNull();
    expect(summarizeQuality([{ ...train, identity_matches: 0 }]).coverage).toBe(0);
  });
});
