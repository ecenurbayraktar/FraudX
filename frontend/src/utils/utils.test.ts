import { describe, expect, it } from "vitest";
import { parseFeatures, withDerived } from "./features";
import { formatAmount, formatProbability, formatRelativeTime, formatScore, shortVersion } from "./format";
import { rates, riskBands, riskLevel } from "./risk";

const policy = { policy: "Recall >= 80%", threshold: 0.25, precision: 0, recall: 0, f1: 0, false_positives: 0, false_negatives: 0, true_positives: 0 };

describe("risk levels", () => {
  it("treats a probability equal to the threshold as high, like the API", () => {
    const bands = riskBands(0.7, [policy]);
    expect([0.24, 0.25, 0.699, 0.7].map((p) => riskLevel(p, bands))).toEqual(["low", "medium", "medium", "high"]);
  });
  it("omits medium when no policy is recorded", () => {
    expect(riskLevel(0.6, riskBands(0.7))).toBe("low");
  });
  it("matches the recorded holdout precision and recall", () => {
    const result = rates({ tp: 1436, fp: 1275, fn: 1647 });
    expect(result.precision).toBeCloseTo(0.52969, 5);
    expect(result.recall).toBeCloseTo(0.46578, 5);
    expect(rates({ tp: 0, fp: 0, fn: 0 }).f1).toBe(0);
  });
});

describe("formatting", () => {
  it("never rounds an uncertain score to a certain one", () => {
    expect(formatScore(99.997)).toBe(">99.9");
    expect(formatScore(0.0002)).toBe("<0.1");
    expect(formatScore(14.4155)).toBe("14.4");
    expect([0.99997, 0.00000274, 0.0421].map(formatProbability)).toEqual([">0.9999", "<0.0001", "0.0421"]);
  });
  it("shows relative time and unknown amounts", () => {
    expect(formatRelativeTime(86_400 * 162 + 3600 * 14 + 60 * 4)).toEqual({ day: "Day 162", time: "14:04" });
    expect(formatAmount(null)).toBe("Not recorded");
    expect(shortVersion("lightgbm-e07080466c60810")).toBe("lightgbm-e0708046");
  });
});

describe("feature payloads", () => {
  const required = ["TransactionAmt", "TransactionAmt_log", "C1"];
  it("keeps the log column in step with the amount", () => {
    expect(withDerived({ TransactionAmt: 0, TransactionAmt_log: 9 }).TransactionAmt_log).toBe(0);
    expect(withDerived({ TransactionAmt: null, TransactionAmt_log: 9 }).TransactionAmt_log).toBeNull();
  });
  it("accepts a wrapped or bare object and rejects bad ones", () => {
    const features = { TransactionAmt: 5, TransactionAmt_log: 1, C1: null };
    expect(parseFeatures(JSON.stringify({ features }), required)).toEqual(features);
    expect(() => parseFeatures("{", required)).toThrow(/valid JSON/);
    expect(() => parseFeatures('{"C1":1}', required)).toThrow(/2 features are missing/);
    expect(() => parseFeatures(JSON.stringify({ ...features, X: 1 }), required)).toThrow(/not model features: X/);
    expect(() => parseFeatures(JSON.stringify({ ...features, C1: "1" }), required)).toThrow(/C1 must be/);
  });
});
