"""Export local FraudX results as JSON for the dashboard. Reads only, writes to frontend/public/data.

Run from the repository root:
    python frontend/scripts/export_data.py            # reports plus curves from the trained model
    python frontend/scripts/export_data.py --reports-only

Outputs are aggregates. No transaction row, identifier or feature value is written.
Missing inputs are skipped, and the dashboard shows which results are unavailable.
"""

import argparse
import csv
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "data"
METRICS = ROOT / "reports" / "metrics"
sys.path.insert(0, str(ROOT))


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_table(path):
    def value(text):
        if not text:
            return None
        try:
            return float(text)
        except ValueError:
            return text

    with path.open(encoding="utf-8", newline="") as stream:
        return [{key: value(cell) for key, cell in row.items()} for row in csv.DictReader(stream)]


def local_examples(path):
    # The figure path and row index are local details the dashboard does not need.
    keep = ("example", "predicted_score", "decision_threshold", "predicted_fraud", "actual_fraud",
            "top_contributions_raw_score")
    return [{key: row[key] for key in keep} for row in read_json(path)]


def source_quality(path):
    """Join aggregate audits by file name. Only publish counters for known source files."""
    missing = {row["dataset"]: row for row in read_table(path / "missing_value_summary.csv")}
    keys = {row["dataset"]: row for row in read_table(path / "primary_key_validation.csv")}
    results = []
    for split in ("train", "test"):
        for table in ("transaction", "identity"):
            name = f"{split}_{table}.csv"
            if name not in keys or name not in missing:
                continue
            results.append({
                "dataset": name,
                **{key: int(keys[name][key]) for key in ("total_records", "missing_ids", "duplicate_ids")},
                **{key: int(missing[name][key]) for key in
                   ("total_columns", "columns_with_missing", "columns_above_50_percent")},
            })
    return results


REPORTS = {
    "baseline_validation": (METRICS / "baseline_validation.json", read_json),
    "logistic_validation": (METRICS / "logistic_validation.json", read_json),
    "holdout_metrics": (METRICS / "final_holdout_metrics.json", read_json),
    "threshold_policies": (METRICS / "threshold_policies.json", read_json),
    "shap_global": (METRICS / "shap_global_importance.csv", read_table),
    "gain_importance": (METRICS / "feature_importance.csv", read_table),
    "shap_local": (METRICS / "shap_local_examples.json", local_examples),
    "daily": (ROOT / "reports/eda/daily_fraud_analysis.csv", read_table),
    "frequency_mappings": (ROOT / "artifacts/features/frequency_mappings.json", read_json),
    "model_metadata": (
        ROOT / "artifacts/models/lightgbm_metadata.json",
        lambda path: {k: v for k, v in read_json(path).items() if k != "feature_columns"},
    ),
    "etl_summary": (ROOT / "reports/data_quality/etl_summary.json", read_json),
}


def score_split(service, split):
    import numpy as np
    import pandas as pd

    files = sorted((ROOT / "data/processed/encoded" / split).glob("part-*.parquet"))
    if not files:
        raise FileNotFoundError(f"No encoded {split} partitions")
    features = list(service.feature_columns)
    labels, scores = [], []
    for path in files:
        frame = pd.read_parquet(path, columns=[*features, "isFraud"])
        scores.append(service.predict_batch(frame[features]))
        labels.append(frame["isFraud"].to_numpy(dtype=int))
    return np.concatenate(labels), np.concatenate(scores)


def evaluate(labels, scores, medium, high, points=160):
    import numpy as np
    from sklearn.metrics import average_precision_score, precision_recall_curve, roc_auc_score, roc_curve

    def thin(x, *others):
        # Even spacing along x keeps the curve shape with a small file.
        picks = np.searchsorted(x, np.linspace(x[0], x[-1], points)).clip(0, len(x) - 1)
        picks = np.unique(np.concatenate([[0], picks, [len(x) - 1]]))
        return [[round(float(c[i]), 5) for c in (x, *others)] for i in picks]

    precision, recall, _ = precision_recall_curve(labels, scores)
    fpr, tpr, _ = roc_curve(labels, scores)
    fraud = int(labels.sum())
    sweep = []
    for step in range(1, 100):
        flagged = scores >= step / 100
        tp = int(labels[flagged].sum())
        fp = int(flagged.sum()) - tp
        sweep.append({"threshold": step / 100, "tp": tp, "fp": fp, "fn": fraud - tp,
                      "tn": len(labels) - fraud - fp})
    bands = None
    if medium is not None:
        level = np.digitize(scores, [medium, high])
        bands = {name: {"total": int((level == i).sum()), "fraud": int(labels[level == i].sum())}
                 for i, name in enumerate(("low", "medium", "high"))}
    edges = np.linspace(0, 1, 21)
    return {
        "rows": len(labels),
        "fraud": fraud,
        "pr_auc": float(average_precision_score(labels, scores)),
        "roc_auc": float(roc_auc_score(labels, scores)),
        "pr_curve": thin(recall[::-1], precision[::-1]),
        "roc_curve": thin(fpr, tpr),
        "sweep": sweep,
        "bands": bands,
        "histogram": [
            {"from": round(float(low) * 100), "to": round(float(high) * 100), "legit": int(a), "fraud": int(b)}
            for low, high, a, b in zip(edges[:-1], edges[1:], np.histogram(scores[labels == 0], edges)[0],
                                       np.histogram(scores[labels == 1], edges)[0])
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--reports-only", action="store_true", help="Skip scoring with the trained model")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    available = []

    def publish(name, data):
        (OUT / f"{name}.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
        available.append(name)
        print("exported", name)

    for name, (path, reader) in REPORTS.items():
        if path.is_file():
            publish(name, reader(path))
        else:
            (OUT / f"{name}.json").unlink(missing_ok=True)
            print("skipped", name, "- missing", path.relative_to(ROOT))

    audit = ROOT / "reports/data_quality"
    if all((audit / file).is_file() for file in ("missing_value_summary.csv", "primary_key_validation.csv")):
        publish("source_quality", source_quality(audit))
    else:
        (OUT / "source_quality.json").unlink(missing_ok=True)

    beeswarm = ROOT / "reports/figures/shap_global_beeswarm.png"
    if beeswarm.is_file():
        shutil.copyfile(beeswarm, OUT / "shap_global_beeswarm.png")

    if not args.reports_only:
        from backend.app.inference import FraudInferenceService

        service = FraudInferenceService()
        result = {"model_version": service.model_version, "threshold": service.threshold}
        # Medium starts where the recorded 80% recall policy does. See src/utils/risk.ts.
        policies = METRICS / "threshold_policies.json"
        medium = next((row["threshold"] for row in (read_json(policies) if policies.is_file() else [])
                       if row["policy"] == "Recall >= 80%" and row["threshold"] < service.threshold), None)
        for split in ("validation", "holdout"):
            result[split] = evaluate(*score_split(service, split), medium, service.threshold)

        # The curves must describe the same model as the recorded evaluation.
        recorded = METRICS / "final_holdout_metrics.json"
        if recorded.is_file():
            expected = read_json(recorded)
            for key in ("pr_auc", "roc_auc"):
                if abs(expected[key] - result["holdout"][key]) > 1e-6:
                    raise ValueError(f"{key} differs from {recorded.name}. Re-run the evaluation first.")
        publish("evaluation", result)
    elif (OUT / "evaluation.json").is_file():
        available.append("evaluation")

    manifest = {"exported_at": datetime.now(timezone.utc).isoformat(), "available": available}
    (OUT / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


if __name__ == "__main__":
    main()
