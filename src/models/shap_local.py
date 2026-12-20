"""FraudX Phase 8.3: local SHAP explanations on validation samples."""
import json
import warnings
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
DATA_DIR = ROOT / "data" / "processed" / "model_ready" / "validation"
FIGURE_DIR = ROOT / "reports" / "figures"
METRICS_DIR = ROOT / "reports" / "metrics"


def main():
    model = joblib.load(MODEL_DIR / "lightgbm_model.joblib")  # trusted local artifact only
    with (MODEL_DIR / "lightgbm_metadata.json").open(encoding="utf-8") as f:
        metadata = json.load(f)

    files = sorted(DATA_DIR.glob("part-*.parquet"))
    if not files:
        raise FileNotFoundError(f"No validation parquet files in {DATA_DIR}")
    df = pd.concat((pd.read_parquet(p) for p in files), ignore_index=True)
    features = metadata["feature_columns"]
    missing = sorted(set(features) - set(df.columns))
    if missing:
        raise ValueError(f"Missing features: {missing}")
    X = df.loc[:, features]
    if list(X.columns) != list(model.feature_name_):
        raise ValueError("Model feature order mismatch")
    probabilities = model.predict_proba(X)[:, 1]
    threshold = float(metadata["threshold"])

    # Two contrasting predictions; these are examples, not representative statistics.
    chosen = [("highest_score", int(np.argmax(probabilities))),
              ("lowest_score", int(np.argmin(probabilities)))]
    explainer = shap.TreeExplainer(model)
    FIGURE_DIR.mkdir(parents=True, exist_ok=True)
    METRICS_DIR.mkdir(parents=True, exist_ok=True)
    output = []

    for name, idx in chosen:
        sample = X.iloc[[idx]]
        with warnings.catch_warnings():
            warnings.filterwarnings("ignore", message="LightGBM binary classifier with TreeExplainer shap values output has changed")
            raw = explainer.shap_values(sample)
        base = explainer.expected_value
        # SHAP versions differ: binary output may be a list of per-class arrays.
        if isinstance(raw, list):
            vals = np.asarray(raw[-1])[0]
            base_val = float(np.asarray(base).reshape(-1)[-1])
        else:
            arr = np.asarray(raw)
            if arr.ndim == 3:
                vals = arr[0, :, -1]
                base_val = float(np.asarray(base).reshape(-1)[-1])
            elif arr.ndim == 2:
                vals = arr[0]
                base_val = float(np.asarray(base).reshape(-1)[-1])
            else:
                raise ValueError(f"Unexpected SHAP array shape: {arr.shape}")
        vals = np.asarray(vals, dtype=float)
        if len(vals) != len(features):
            raise ValueError("SHAP feature count mismatch")

        explanation = shap.Explanation(
            values=vals,
            base_values=base_val,
            data=sample.iloc[0].to_numpy(),
            feature_names=features,
        )
        shap.plots.waterfall(explanation, max_display=15, show=False)
        fig = plt.gcf()
        fig.set_size_inches(12, 8)
        fig.tight_layout()
        path = FIGURE_DIR / f"shap_local_{name}.png"
        fig.savefig(path, dpi=180, bbox_inches="tight")
        plt.close(fig)

        top = np.argsort(np.abs(vals))[::-1][:10]
        summary = {
            "example": name,
            "validation_row_index": idx,
            "predicted_score": float(probabilities[idx]),
            "decision_threshold": threshold,
            "predicted_fraud": bool(probabilities[idx] >= threshold),
            "actual_fraud": int(df.iloc[idx]["isFraud"]),
            "top_contributions_raw_score": [
                {"feature": features[j], "shap_value": float(vals[j])}
                for j in top
            ],
            "figure": str(path.relative_to(ROOT)),
        }
        output.append(summary)
        print(f"\n=== {name.upper()} ===")
        print(f"Validation row: {idx} | Predicted score: {probabilities[idx]:.6f}")
        print(f"Actual fraud: {summary['actual_fraud']} | Predicted fraud: {summary['predicted_fraud']}")
        print(pd.DataFrame(summary["top_contributions_raw_score"]).to_string(index=False))
        print("Figure:", path)

    report = METRICS_DIR / "shap_local_examples.json"
    report.write_text(json.dumps(output, indent=2), encoding="utf-8")
    print("\nSaved report:", report)
    print("SHAP values explain raw model scores; do not interpret them as probability changes.")


if __name__ == "__main__":
    main()
