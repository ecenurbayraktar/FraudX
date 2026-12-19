
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
)


ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "artifacts" / "models"
DATA_DIR = ROOT / "data" / "processed" / "model_ready"


def main():
    model_path = MODEL_DIR / "lightgbm_model.joblib"
    metadata_path = MODEL_DIR / "lightgbm_metadata.json"

    if not model_path.exists() or not metadata_path.exists():
        raise FileNotFoundError("Model artifacts not found")

    # Load only artifacts generated locally and trusted.
    model = joblib.load(model_path)

    with open(metadata_path, encoding="utf-8") as f:
        metadata = json.load(f)

    files = sorted((DATA_DIR / "validation").glob("part-*.parquet"))

    if not files:
        raise FileNotFoundError("Validation dataset not found")

    df = pd.concat(
        [pd.read_parquet(file) for file in files],
        ignore_index=True,
    )

    y = df["isFraud"].astype("int8")

    feature_columns = metadata["feature_columns"]
    missing_columns = set(feature_columns) - set(df.columns)

    if missing_columns:
        raise ValueError(
            f"Missing model features: {sorted(missing_columns)}"
        )

    X = df.loc[:, feature_columns]

    if list(X.columns) != list(model.feature_name_):
        raise ValueError("Feature order differs from trained model")

    probabilities = model.predict_proba(X)[:, 1]
    threshold = float(metadata["threshold"])
    predictions = (probabilities >= threshold).astype(int)

    pr_auc = average_precision_score(y, probabilities)
    f1 = f1_score(y, predictions)

    print("\n=== ARTIFACT VALIDATION ===")
    print("Features:", len(feature_columns))
    print("Threshold:", round(threshold, 4))
    print("PR-AUC:", round(pr_auc, 4))
    print("F1:", round(f1, 4))
    print("Confusion Matrix:")
    print(confusion_matrix(y, predictions))

    assert np.isclose(
        pr_auc,
        metadata["validation_metrics"]["pr_auc"],
        atol=1e-8,
    ), "PR-AUC differs from saved metadata"

    assert np.isclose(
        f1,
        metadata["validation_metrics"]["optimized_f1"],
        atol=1e-8,
    ), "F1 differs from saved metadata"

    print("\nModel artifact validation PASSED")


if __name__ == "__main__":
    main()
