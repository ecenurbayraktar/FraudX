"""Single-transaction inference for FraudX's model-ready LightGBM features."""

import hashlib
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

        with (model_dir / "lightgbm_model.joblib").open("rb") as stream:
            fingerprint = hashlib.file_digest(stream, "sha256")
            stream.seek(0)
            model = joblib.load(stream)
        if not isinstance(model, LGBMClassifier) or not np.array_equal(model.classes_, [0, 1]):
            raise ValueError("Expected a binary LightGBM classifier with classes [0, 1]")
        if columns != model.feature_name_:
            raise ValueError("Feature names or order differ from the trained model")
        if metadata.get("best_iteration") != model.best_iteration_:
            raise ValueError("Best iteration differs from the trained model")

        self._model = model
        self.feature_columns = tuple(columns)
        self.threshold = float(threshold)
        # A new decision threshold must produce a separate, auditable score history.
        fingerprint.update(self.threshold.hex().encode("ascii"))
        self.model_version = "lightgbm-" + fingerprint.hexdigest()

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
        frame = pd.DataFrame(row, columns=self.feature_columns)
        probability = float(self._probabilities(frame, n_jobs=1)[0])
        return {
            "fraud_probability": probability,
            "risk_score": 100 * probability,
            "threshold": self.threshold,
            "is_fraud": probability >= self.threshold,
        }

    def predict_batch(self, frame: pd.DataFrame) -> np.ndarray:
        """Score preprocessed numeric rows in input order, with no identifiers or labels."""
        if frame.empty or not frame.columns.is_unique or set(frame.columns) != set(self.feature_columns):
            raise ValueError("Expected one or more rows with the exact model features")
        if not all(dtype.kind in "iuf" for dtype in frame.dtypes):
            raise ValueError("Batch features must be numeric")
        ordered = frame.loc[:, list(self.feature_columns)].astype("float32")
        return self._probabilities(ordered, n_jobs=2)

    def _probabilities(self, frame: pd.DataFrame, n_jobs: int) -> np.ndarray:
        values = frame.to_numpy(copy=False)
        if np.isinf(values).any() or np.isnan(values).all(axis=1).any():
            raise ValueError("At least one finite feature per row is required and infinity is invalid")
        scores = self._model.predict_proba(frame, n_jobs=n_jobs)[:, 1]
        if len(scores) != len(frame) or not ((scores >= 0) & (scores <= 1)).all():
            raise RuntimeError("Model returned an invalid fraud probability")
        return scores
