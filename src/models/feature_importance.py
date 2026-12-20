"""Export gain-based LightGBM feature importance for FraudX.

Run from the repository root:
    python -m src.models.feature_importance
"""

import json
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "artifacts" / "models"
FIGURE_DIR = ROOT / "reports" / "figures"
METRICS_DIR = ROOT / "reports" / "metrics"


def main() -> None:
    model_path = MODEL_DIR / "lightgbm_model.joblib"
    metadata_path = MODEL_DIR / "lightgbm_metadata.json"

    if not model_path.is_file() or not metadata_path.is_file():
        raise FileNotFoundError("Trained model or metadata not found in artifacts/models")

    # Only load model artifacts you created yourself or otherwise trust.
    model = joblib.load(model_path)
    with metadata_path.open("r", encoding="utf-8") as f:
        metadata = json.load(f)

    feature_names = metadata["feature_columns"]
    if feature_names != list(model.feature_name_):
        raise ValueError("Saved feature names/order do not match the model")

    gain = model.booster_.feature_importance(importance_type="gain")
    importance_df = pd.DataFrame({
        "feature": feature_names,
        "importance_gain": gain,
    }).sort_values("importance_gain", ascending=False).reset_index(drop=True)

    total_gain = importance_df["importance_gain"].sum()
    if total_gain <= 0:
        raise ValueError("No positive feature gain found")

    importance_df["importance_percent"] = (
        importance_df["importance_gain"] / total_gain * 100
    )

    FIGURE_DIR.mkdir(parents=True, exist_ok=True)
    METRICS_DIR.mkdir(parents=True, exist_ok=True)

    csv_path = METRICS_DIR / "feature_importance.csv"
    importance_df.to_csv(csv_path, index=False)

    top20 = importance_df.head(20)
    print("\n=== TOP 20 FEATURES ===")
    print(top20.to_string(index=False))

    fig, ax = plt.subplots(figsize=(11, 8))
    ax.barh(top20["feature"].iloc[::-1], top20["importance_percent"].iloc[::-1])
    ax.set_xlabel("Share of Total Gain (%)")
    ax.set_ylabel("Feature")
    ax.set_title("FraudX - LightGBM Top 20 Feature Importances")
    fig.tight_layout()

    figure_path = FIGURE_DIR / "lightgbm_feature_importance.png"
    fig.savefig(figure_path, dpi=200)
    plt.close(fig)

    print("\nSaved CSV:", csv_path)
    print("Saved figure:", figure_path)


if __name__ == "__main__":
    main()
