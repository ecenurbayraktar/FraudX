
from pathlib import Path

import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    roc_auc_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
if __package__:
    from .validation_report import save_validation
else:
    from validation_report import save_validation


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
    X = df.drop(columns=["isFraud", "TransactionDT"], errors="ignore")

    return X, y


def main():
    X_train, y_train = load_split("train")
    X_val, y_val = load_split("validation")

    if X_train.columns.tolist() != X_val.columns.tolist():
        raise ValueError("Train and validation features differ")

    # Exclude columns with no observed training values.
    empty_columns = X_train.columns[X_train.isna().all()]
    X_train = X_train.drop(columns=empty_columns)
    X_val = X_val.drop(columns=empty_columns)

    print("Training features:", X_train.shape[1])
    print("Training rows:", X_train.shape[0])
    print("Validation rows:", X_val.shape[0])

    model = Pipeline([
        ("imputer", SimpleImputer(strategy="median", copy=False)),
        ("scaler", StandardScaler(copy=False)),
        ("classifier", LogisticRegression(
            class_weight="balanced",
            max_iter=2000,
            tol=1e-4,
            solver="lbfgs",
            random_state=42,
        )),
    ])

    print("\nTraining Logistic Regression...")
    model.fit(X_train, y_train)
    print("Iterations used:", model.named_steps["classifier"].n_iter_[0])
    probabilities = model.predict_proba(X_val)[:, 1]
    predictions = (probabilities >= 0.5).astype(int)
    save_validation("logistic", y_val, probabilities)

    print("\n=== LOGISTIC REGRESSION RESULTS ===")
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


if __name__ == "__main__":
    main()
