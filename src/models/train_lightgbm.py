
from pathlib import Path

import pandas as pd
import lightgbm as lgb
import json
import joblib
from sklearn.metrics import precision_recall_curve

from sklearn.metrics import (
    average_precision_score,
    roc_auc_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)


ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data" / "processed" / "model_ready"


def load_split(split):
    files = sorted((DATA_DIR / split).glob("part-*.parquet"))

    if not files:
        raise ValueError(f"No files found: {split}")

    df = pd.concat(
        [pd.read_parquet(file) for file in files],
        ignore_index=True,
    )

    y = df["isFraud"].astype("int8")
    X = df.drop(
        columns=["isFraud", "TransactionDT"],
        errors="ignore",
    )

    return X, y


def main():
    X_train, y_train = load_split("train")
    X_val, y_val = load_split("validation")

    if X_train.columns.tolist() != X_val.columns.tolist():
        raise ValueError("Train and validation features differ")

    print("Training features:", X_train.shape[1])
    print("Training rows:", len(X_train))
    print("Validation rows:", len(X_val))

    model = lgb.LGBMClassifier(
        objective="binary",
        n_estimators=2000,
        learning_rate=0.05,
        num_leaves=31,
        max_depth=-1,
        class_weight="balanced",
        random_state=42,
        n_jobs=-1,
        verbosity=-1,
    )

    print("\nTraining LightGBM...")


    model.fit(
    X_train,
    y_train,
    eval_X=X_val,
    eval_y=y_val,
    eval_metric="average_precision",
    callbacks=[
        lgb.early_stopping(
            stopping_rounds=100,
            first_metric_only=True,
            verbose=True,
        ),
        lgb.log_evaluation(period=200),
    ],
)


    probabilities = model.predict_proba(X_val)[:, 1]
    predictions = (probabilities >= 0.5).astype(int)

    

    print("\n=== LIGHTGBM RESULTS ===")
    print("Best iteration:", model.best_iteration_)

    print("PR-AUC:", round(
        average_precision_score(y_val, probabilities), 4
    ))
    print("ROC-AUC:", round(
        roc_auc_score(y_val, probabilities), 4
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

    print("\nConfusion Matrix:")
    print(confusion_matrix(y_val, predictions))


    # Threshold optimization on validation data
    precision, recall, thresholds = precision_recall_curve(
        y_val, probabilities
    )

    # The final precision/recall point has no threshold.
    f1_scores = (
        2 * precision[:-1] * recall[:-1]
        / (precision[:-1] + recall[:-1] + 1e-12)
    )

    best_idx = f1_scores.argmax()
    best_threshold = thresholds[best_idx]

    optimized_predictions = (
        probabilities >= best_threshold
    ).astype(int)

    print("\n=== THRESHOLD OPTIMIZATION ===")
    print("Best threshold:", round(float(best_threshold), 4))
    print("Best validation F1:", round(float(f1_scores[best_idx]), 4))

    print("Precision:", round(
        precision_score(
            y_val, optimized_predictions, zero_division=0
        ), 4
    ))
    print("Recall:", round(
        recall_score(
            y_val, optimized_predictions, zero_division=0
        ), 4
    ))

    print("\nOptimized Confusion Matrix:")
    print(confusion_matrix(y_val, optimized_predictions))

    
    # Save trained model and metadata
    artifact_dir = ROOT / "artifacts" / "models"
    artifact_dir.mkdir(parents=True, exist_ok=True)

    model_path = artifact_dir / "lightgbm_model.joblib"
    metadata_path = artifact_dir / "lightgbm_metadata.json"

    joblib.dump(model, model_path)

    metadata = {
        "model_type": "LightGBM",
        "best_iteration": int(model.best_iteration_),
        "threshold": float(best_threshold),
        "feature_columns": X_train.columns.tolist(),
        "validation_metrics": {
            "pr_auc": float(
                average_precision_score(y_val, probabilities)
            ),
            "roc_auc": float(
                roc_auc_score(y_val, probabilities)
            ),
            "optimized_f1": float(f1_scores[best_idx]),
        },
    }

    with open(metadata_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print("\n=== MODEL ARTIFACTS ===")
    print("Model saved:", model_path)
    print("Metadata saved:", metadata_path)



if __name__ == "__main__":
    main()
