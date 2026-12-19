
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from sklearn.metrics import (
    precision_recall_curve,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)


ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "artifacts" / "models"
DATA_DIR = ROOT / "data" / "processed" / "model_ready"


def load_validation():
    files = sorted(
        (DATA_DIR / "validation").glob("part-*.parquet")
    )

    if not files:
        raise FileNotFoundError("Validation data not found")

    return pd.concat(
        [pd.read_parquet(file) for file in files],
        ignore_index=True,
    )


def evaluate_policy(name, threshold, y_true, probabilities):
    predictions = (probabilities >= threshold).astype(int)

    tn, fp, fn, tp = confusion_matrix(
        y_true, predictions, labels=[0, 1]
    ).ravel()

    return {
        "policy": name,
        "threshold": float(threshold),
        "precision": float(precision_score(
            y_true, predictions, zero_division=0
        )),
        "recall": float(recall_score(
            y_true, predictions, zero_division=0
        )),
        "f1": float(f1_score(
            y_true, predictions, zero_division=0
        )),
        "false_positives": int(fp),
        "false_negatives": int(fn),
        "true_positives": int(tp),
    }


def main():
    model = joblib.load(
        MODEL_DIR / "lightgbm_model.joblib"
    )

    with open(
        MODEL_DIR / "lightgbm_metadata.json",
        encoding="utf-8",
    ) as f:
        metadata = json.load(f)

    df = load_validation()

    X = df[metadata["feature_columns"]]
    y = df["isFraud"].astype("int8")

    probabilities = model.predict_proba(X)[:, 1]

    precision, recall, thresholds = precision_recall_curve(
        y, probabilities
    )

    # Last precision/recall point has no threshold.
    candidate_precision = precision[:-1]
    candidate_recall = recall[:-1]

    results = []

    results.append(
        evaluate_policy(
            "F1-optimal",
            metadata["threshold"],
            y,
            probabilities,
        )
    )

    for target in [0.70, 0.80]:
        valid_indices = np.where(
            candidate_recall >= target
        )[0]

        if len(valid_indices) == 0:
            raise ValueError(
                f"No threshold meets recall >= {target}"
            )

        # Maximize precision among thresholds satisfying recall.
        best_idx = valid_indices[
            np.argmax(candidate_precision[valid_indices])
        ]

        results.append(
            evaluate_policy(
                f"Recall >= {target:.0%}",
                thresholds[best_idx],
                y,
                probabilities,
            )
        )

    result_df = pd.DataFrame(results)

    print("\n=== THRESHOLD POLICY COMPARISON ===")
    print(result_df.to_string(index=False))

    output_dir = ROOT / "reports" / "metrics"
    output_dir.mkdir(parents=True, exist_ok=True)

    output_path = output_dir / "threshold_policies.json"

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

    print("\nSaved:", output_path)


if __name__ == "__main__":
    main()
