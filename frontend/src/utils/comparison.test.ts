import { expect, it } from "vitest";
import type { ValidationReport } from "@/api/types";
import { baselineValues } from "./comparison";

const report: ValidationReport = {
  dataset: "validation", rows: 100, fraud: 4, threshold: 0.5, pr_auc: 0.04, roc_auc: 0.5,
  confusion_matrix: { tn: 96, fp: 0, fn: 4, tp: 0 },
};

it("preserves zero scores and computes precision, recall and F1 from counts", () => {
  expect(baselineValues(report, report)).toEqual([0.5, 0.04, 0.5, 0, 0, 0]);
  const mixed = { ...report, confusion_matrix: { tn: 95, fp: 1, fn: 1, tp: 3 } };
  expect(baselineValues(mixed, report)?.slice(-3)).toEqual([0.75, 0.75, 0.75]);
});

it("excludes missing or incompatible validation results", () => {
  expect(baselineValues(undefined, report)).toBeNull();
  expect(baselineValues(report, { rows: 100, fraud: 5 })).toBeNull();
  expect(baselineValues({ ...report, rows: 101 }, { rows: 101, fraud: 4 })).toBeNull();
});
