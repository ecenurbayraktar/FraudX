"""Inference tests use synthetic artifacts and optionally the local FraudX model."""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest
from lightgbm import LGBMClassifier

from backend.app.inference import MODEL_DIR, FraudInferenceService


@pytest.fixture(scope="module")
def model():
    frame = pd.DataFrame(np.zeros((40, 412), dtype=np.float32), columns=[f"x{i}" for i in range(412)])
    frame["x0"] = [0.0, 1.0] * 20
    return LGBMClassifier(n_estimators=2, min_child_samples=2, n_jobs=1, verbosity=-1).fit(
        frame, frame["x0"].astype(int)
    )


def save_artifacts(directory, model, **changes):
    metadata = {
        "model_type": "LightGBM",
        "feature_columns": model.feature_name_,
        "best_iteration": model.best_iteration_,
        "threshold": 0.55,
        **changes,
    }
    (directory / "lightgbm_metadata.json").write_text(json.dumps(metadata), encoding="utf-8")
    joblib.dump(model, directory / "lightgbm_model.joblib")


@pytest.fixture(scope="module")
def service(tmp_path_factory, model):
    directory = tmp_path_factory.mktemp("model")
    save_artifacts(directory, model)
    return FraudInferenceService(directory)


def test_named_features_and_threshold_boundary(tmp_path, model):
    row = dict.fromkeys(reversed(model.feature_name_), None)
    row["x0"] = 1.0
    row["x1"] = np.nan
    expected = pd.DataFrame([row], columns=model.feature_name_, dtype="float32")
    score = float(model.predict_proba(expected)[0, 1])
    save_artifacts(tmp_path, model, threshold=score)
    service = FraudInferenceService(tmp_path)

    assert service.model_info()["feature_count"] == 412
    assert service.predict(row) == {
        "fraud_probability": score,
        "risk_score": score * 100,
        "threshold": score,
        "is_fraud": True,
    }
    assert service.predict({**row, "x0": 0})["is_fraud"] is False


def test_rejects_wrong_keys_even_at_correct_count(service):
    row = dict.fromkeys(service.feature_columns, 0)
    row["isFraud"] = row.pop("x0")
    with pytest.raises(ValueError, match="x0.*isFraud"):
        service.predict(row)


@pytest.mark.parametrize("value", [True, "1", np.inf, -np.inf, 1e80, 10**400, []])
def test_rejects_invalid_values(service, value):
    row = dict.fromkeys(service.feature_columns, 0)
    row["x0"] = value
    with pytest.raises(ValueError):
        service.predict(row)


def test_rejects_empty_transaction(service):
    with pytest.raises(ValueError, match="At least one"):
        service.predict(dict.fromkeys(service.feature_columns, None))


@pytest.mark.parametrize("threshold", [-0.1, 1.1, True, "0.5", None, np.nan])
def test_invalid_threshold(tmp_path, model, threshold):
    save_artifacts(tmp_path, model, threshold=threshold)
    with pytest.raises(ValueError, match="threshold"):
        FraudInferenceService(tmp_path)


def test_mismatched_artifacts(tmp_path, model):
    save_artifacts(tmp_path, model, feature_columns=model.feature_name_[::-1])
    with pytest.raises(ValueError, match="order"):
        FraudInferenceService(tmp_path)


def test_missing_artifacts(tmp_path):
    with pytest.raises(FileNotFoundError):
        FraudInferenceService(tmp_path)


def test_local_model_parity():
    validation = Path(__file__).resolve().parents[1] / "data/processed/model_ready/validation"
    part = validation / "part-00000.parquet"
    if not part.exists() or not (MODEL_DIR / "lightgbm_model.joblib").exists():
        pytest.skip("Local validation data and trained model required")

    service = FraudInferenceService()
    model = joblib.load(MODEL_DIR / "lightgbm_model.joblib")
    frame = pd.read_parquet(part, columns=model.feature_name_).head(16)
    expected = model.predict_proba(frame)[:, 1]
    records = frame.iloc[:, ::-1].to_dict("records")
    predictions = [service.predict(row) for row in records]
    np.testing.assert_allclose(
        [item["fraud_probability"] for item in predictions], expected, rtol=0, atol=1e-12
    )
    np.testing.assert_array_equal(
        [item["is_fraud"] for item in predictions], expected >= service.threshold
    )


def test_batch_and_single_predictions_match(service):
    frame = pd.DataFrame(0.0, index=[9, 3], columns=list(reversed(service.feature_columns)))
    frame.loc[9, "x0"] = 1
    frame["x1"] = np.nan
    expected = [service.predict(row)["fraud_probability"] for row in frame.to_dict("records")]
    np.testing.assert_allclose(service.predict_batch(frame), expected, atol=1e-12, rtol=0)
    with pytest.raises(ValueError):
        service.predict_batch(frame.assign(isFraud=1))


def test_threshold_versions_are_distinct(tmp_path, model):
    save_artifacts(tmp_path, model)
    first = FraudInferenceService(tmp_path)
    assert first.model_version == FraudInferenceService(tmp_path).model_version
    save_artifacts(tmp_path, model, threshold=0.2)
    assert first.model_version != FraudInferenceService(tmp_path).model_version
