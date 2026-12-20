"""FraudX: global SHAP analysis on a reproducible validation sample.

Run from the project root:
    python -m src.models.shap_global

Requires: shap, joblib, pandas, pyarrow, matplotlib, numpy.
Only load model artifacts you created and trust.
"""
import json
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import shap

ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "artifacts" / "models"
VALIDATION_DIR = ROOT / "data" / "processed" / "model_ready" / "validation"
FIGURE_DIR = ROOT / "reports" / "figures"
METRICS_DIR = ROOT / "reports" / "metrics"
SAMPLE_SIZE = 1000
RANDOM_STATE = 42


def main():
    model = joblib.load(MODEL_DIR / "lightgbm_model.joblib")
    with (MODEL_DIR / "lightgbm_metadata.json").open(encoding="utf-8") as f:
        metadata = json.load(f)

    columns = metadata["feature_columns"]
    if columns != list(model.feature_name_):
        raise ValueError("Model feature names/order do not match metadata")

    parts = sorted(VALIDATION_DIR.glob("part-*.parquet"))
    if not parts:
        raise FileNotFoundError(f"No validation parquet parts in {VALIDATION_DIR}")

    # Read only model features, not the target, and sample reproducibly.
    data = pd.concat([pd.read_parquet(p, columns=columns) for p in parts], ignore_index=True)
    X = data.sample(n=min(SAMPLE_SIZE, len(data)), random_state=RANDOM_STATE).copy()
    del data

    print(f"Validation sample: {len(X)} rows, {X.shape[1]} features")
    print("Computing SHAP values (this can take a while)...")
    explainer = shap.TreeExplainer(model.booster_, model_output="raw")
    values = explainer.shap_values(X)

    # Support SHAP's legacy binary-class list output and modern 2-D array.
    if isinstance(values, list):
        values = values[-1]
    values = np.asarray(values)
    if values.ndim == 3:
        values = values[:, :, -1]
    if values.shape != X.shape:
        raise ValueError(f"Unexpected SHAP shape: {values.shape}; X shape: {X.shape}")

    summary = pd.DataFrame({
        "feature": columns,
        "mean_abs_shap": np.abs(values).mean(axis=0),
    }).sort_values("mean_abs_shap", ascending=False, ignore_index=True)

    FIGURE_DIR.mkdir(parents=True, exist_ok=True)
    METRICS_DIR.mkdir(parents=True, exist_ok=True)
    csv_path = METRICS_DIR / "shap_global_importance.csv"
    plot_path = FIGURE_DIR / "shap_global_beeswarm.png"
    summary.to_csv(csv_path, index=False)

    shap.summary_plot(values, X, max_display=20, show=False)
    plt.tight_layout()
    plt.savefig(plot_path, dpi=180, bbox_inches="tight")
    plt.close()

    print("\n=== TOP 20 SHAP FEATURES ===")
    print(summary.head(20).to_string(index=False))
    print("\nSHAP values explain model raw scores (log-odds), not probabilities.")
    print("Saved CSV:", csv_path)
    print("Saved figure:", plot_path)


if __name__ == "__main__":
    main()
