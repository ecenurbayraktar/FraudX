"""Single-transaction inference for FraudX's model-ready LightGBM features."""

import json
from collections.abc import Mapping
from numbers import Real
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier


MODEL_DIR = Path(__file__).resolve().parents[2] / "artifacts" / "models"
FEATURE_COUNT = 412


class FraudInferenceService:
    """Create once at application startup using trusted local artifacts only."""

    def __init__(self, model_dir: Path = MODEL_DIR):
        metadata_path = model_dir / "lightgbm_metadata.json"
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        if not isinstance(metadata, dict) or metadata.get("model_type") != "LightGBM":
            raise ValueError("Expected LightGBM metadata")

        columns = metadata.get("feature_columns")
        if (
            not isinstance(columns, list)
            or len(columns) != FEATURE_COUNT
            or not all(isinstance(name, str) and name for name in columns)
            or len(set(columns)) != FEATURE_COUNT
        ):
            raise ValueError(f"Expected {FEATURE_COUNT} unique feature names")

        threshold = metadata.get("threshold")
        if type(threshold) not in (int, float) or not 0 <= threshold <= 1:
            raise ValueError("Expected a numeric threshold between 0 and 1")

        model = joblib.load(model_dir / "lightgbm_model.joblib")
        if not isinstance(model, LGBMClassifier) or not np.array_equal(model.classes_, [0, 1]):
            raise ValueError("Expected a binary LightGBM classifier with classes [0, 1]")
        if columns != model.feature_name_:
            raise ValueError("Feature names or order differ from the trained model")
        if metadata.get("best_iteration") != model.best_iteration_:
            raise ValueError("Best iteration differs from the trained model")

        self._model = model
        self.feature_columns = tuple(columns)
        self.threshold = float(threshold)

    def model_info(self) -> dict:
        return {
            "model_type": "LightGBM",
            "feature_count": len(self.feature_columns),
            "best_iteration": self._model.best_iteration_,
            "threshold": self.threshold,
        }

    def predict(self, features: Mapping[str, Real | None]) -> dict:
        """Score one named record. Null/NaN values are allowed, absent keys are not."""
        if not isinstance(features, Mapping):
            raise ValueError("Expected a mapping of feature names to values")

        missing = set(self.feature_columns) - features.keys()
        extra = features.keys() - set(self.feature_columns)
        if missing or extra:
            raise ValueError(
                f"Missing features: {sorted(missing)[:5]}. "
                f"Unexpected features: {sorted(map(str, extra))[:5]}."
            )

        values = []
        for name in self.feature_columns:
            value = features[name]
            if value is None:
                value = np.nan
            elif isinstance(value, bool) or not isinstance(value, Real):
                raise ValueError(f"Expected a number or null for {name}")
            values.append(value)

        # Match prepare_model_data: float32 with native LightGBM missing values.
        try:
            with np.errstate(over="raise"):
                row = np.asarray([values], dtype=np.float32)
        except (OverflowError, FloatingPointError) as exc:
            raise ValueError("Feature outside the float32 range") from exc
        if np.isinf(row).any():
            raise ValueError("Infinite feature values are invalid")
        if np.isnan(row).all():
            raise ValueError("At least one feature must have a value")

        frame = pd.DataFrame(row, columns=self.feature_columns)
        probability = float(self._model.predict_proba(frame, n_jobs=1)[0, 1])
        if not 0 <= probability <= 1:
            raise RuntimeError("Model returned an invalid fraud probability")

        return {
            "fraud_probability": probability,
            "risk_score": 100 * probability,
            "threshold": self.threshold,
            "is_fraud": probability >= self.threshold,
        }
