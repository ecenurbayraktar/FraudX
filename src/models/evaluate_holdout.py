
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    roc_auc_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)


ROOT = Path(__file__).resolve().parents[2]

MODEL_DIR = ROOT / "artifacts" / "models"
DATA_DIR = ROOT / "data" / "processed" / "model_ready"
REPORT_DIR = ROOT / "reports" / "metrics"


def load_holdout():
    files = sorted(
        (DATA_DIR / "holdout").glob("part-*.parquet")
    )

    if not files:
        raise FileNotFoundError("Holdout dataset not found")

    return pd.concat(
        [pd.read_parquet(file) for file in files],
        ignore_index=True,
    )


def main():
    model_path = MODEL_DIR / "lightgbm_model.joblib"
    metadata_path = MODEL_DIR / "lightgbm_metadata.json"

    if not model_path.exists() or not metadata_path.exists():
        raise FileNotFoundError("Model artifacts missing")

    # Load only locally generated, trusted model artifacts.
    model = joblib.load(model_path)

    with open(metadata_path, encoding="utf-8") as f:
        metadata = json.load(f)

    threshold = float(metadata["threshold"])
    feature_columns = metadata["feature_columns"]

    # Freeze the previously selected F1-optimal policy.
    if not np.isclose(threshold, 0.727296, atol=1e-6):
        raise ValueError("Unexpected threshold in metadata")

    df = load_holdout()

    missing_columns = set(feature_columns) - set(df.columns)
    if missing_columns:
        raise ValueError(
            f"Missing features: {sorted(missing_columns)}"
        )

    X = df.loc[:, feature_columns]
    y = df["isFraud"].astype("int8")

    if list(X.columns) != list(model.feature_name_):
        raise ValueError("Model feature order mismatch")

    probabilities = model.predict_proba(X)[:, 1]
    predictions = (probabilities >= threshold).astype(int)

    tn, fp, fn, tp = confusion_matrix(
        y, predictions, labels=[0, 1]
    ).ravel()

    metrics = {
        "model": "LightGBM",
        "dataset": "holdout",
        "rows": int(len(y)),
        "fraud_count": int(y.sum()),
        "threshold": threshold,
        "best_iteration": int(metadata["best_iteration"]),
        "accuracy": float(accuracy_score(y, predictions)),
        "pr_auc": float(average_precision_score(y, probabilities)),
        "roc_auc": float(roc_auc_score(y, probabilities)),
        "precision": float(precision_score(
            y, predictions, zero_division=0
        )),
        "recall": float(recall_score(
            y, predictions, zero_division=0
        )),
        "f1": float(f1_score(
            y, predictions, zero_division=0
        )),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
    }

    print("\n=== FINAL HOLDOUT RESULTS ===")
    print("Rows:", metrics["rows"])
    print("Fraud count:", metrics["fraud_count"])
    print("Threshold:", round(threshold, 6))

    for name in [
        "accuracy",
        "pr_auc",
        "roc_auc",
        "precision",
        "recall",
        "f1",
    ]:
        print(f"{name}: {metrics[name]:.4f}")

    print("\nConfusion Matrix:")
    print(np.array([[tn, fp], [fn, tp]]))

    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    report_path = REPORT_DIR / "final_holdout_metrics.json"

    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print("\nFinal report saved:", report_path)


if __name__ == "__main__":
    main()
