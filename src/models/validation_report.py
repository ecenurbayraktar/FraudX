"""Persist aggregate validation metrics for comparison with the served model."""

import json
from pathlib import Path

from sklearn.metrics import average_precision_score, confusion_matrix, roc_auc_score

METRICS = Path(__file__).resolve().parents[2] / "reports/metrics"


def save_validation(name, labels, probabilities, threshold=0.5):
    decisions = probabilities >= threshold
    tn, fp, fn, tp = map(int, confusion_matrix(labels, decisions, labels=[0, 1]).ravel())
    report = {
        "dataset": "validation", "rows": len(labels), "fraud": tp + fn,
        "threshold": threshold, "pr_auc": float(average_precision_score(labels, probabilities)),
        "roc_auc": float(roc_auc_score(labels, probabilities)),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }
    METRICS.mkdir(parents=True, exist_ok=True)
    (METRICS / f"{name}_validation.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )
