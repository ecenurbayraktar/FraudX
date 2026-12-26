import type { ThresholdPolicy } from "@/api/types";

export type RiskLevel = "low" | "medium" | "high";

export interface RiskBands {
  /** Lower bound of Medium as a probability. Null when no recorded policy supports one. */
  mediumFrom: number | null;
  highFrom: number;
}

/**
 * High starts at the model's decision threshold. Medium starts at the recorded policy that
 * recovers 80% of fraud on validation data. Neither bound is chosen in the interface.
 */
export function riskBands(threshold: number, policies: ThresholdPolicy[] = []): RiskBands {
  const wide = policies.find((policy) => policy.policy === "Recall >= 80%");
  return { highFrom: threshold, mediumFrom: wide && wide.threshold < threshold ? wide.threshold : null };
}

export function riskLevel(probability: number, bands: RiskBands): RiskLevel {
  if (probability >= bands.highFrom) return "high";
  return bands.mediumFrom !== null && probability >= bands.mediumFrom ? "medium" : "low";
}

export const RISK_LABEL: Record<RiskLevel, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };

export function rates({ tp, fp, fn }: { tp: number; fp: number; fn: number }) {
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  return { precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0 };
}
