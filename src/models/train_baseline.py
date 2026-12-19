
from pathlib import Path

import numpy as np
import pandas as pd

from sklearn.dummy import DummyClassifier
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    precision_score,
    recall_score,
    f1_score,
)


ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data" / "processed" / "model_ready"


def load_split(split: str):
    files = sorted((DATA_DIR / split).glob("part-*.parquet"))

    if not files:
        raise ValueError(f"No data found for split: {split}")

    df = pd.concat(
        [pd.read_parquet(file) for file in files],
        ignore_index=True,
    )

    y = df["isFraud"]
    X = df.drop(columns=["isFraud"])

    return X, y


def main():
    X_train, y_train = load_split("train")
    X_val, y_val = load_split("validation")

    model = DummyClassifier(
        strategy="most_frequent"
    )

    model.fit(X_train, y_train)

    predictions = model.predict(X_val)
    probabilities = model.predict_proba(X_val)[:, 1]

    print("\n=== BASELINE RESULTS ===")

    print("Accuracy:", round(
        accuracy_score(y_val, predictions), 4
    ))

    print("Precision:", round(
        precision_score(y_val, predictions, zero_division=0), 4
    ))

    print("Recall:", round(
        recall_score(y_val, predictions, zero_division=0), 4
    ))

    print("F1:", round(
        f1_score(y_val, predictions, zero_division=0), 4
    ))

    print("PR-AUC (Average Precision):", round(
        average_precision_score(y_val, probabilities), 4
    ))

    print("\nConfusion Matrix:")
    print(confusion_matrix(y_val, predictions))


if __name__ == "__main__":
    main()
