import type { SplitEvaluation, ValidationReport } from "@/api/types";
import { rates } from "./risk";

export function baselineValues(report: ValidationReport | undefined, reference: Pick<SplitEvaluation, "rows" | "fraud">) {
  if (!report || report.dataset !== "validation" || report.rows !== reference.rows || report.fraud !== reference.fraud) return null;
  const { tp, fp, fn, tn } = report.confusion_matrix;
  if (tp + fn !== reference.fraud || tp + fp + fn + tn !== reference.rows) return null;
  const result = rates({ tp, fp, fn });
  return [report.threshold, report.pr_auc, report.roc_auc, result.precision, result.recall, result.f1];
}
