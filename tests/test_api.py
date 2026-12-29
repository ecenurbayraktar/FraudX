"""HTTP integration tests with real LightGBM inference and isolated model files."""

import json
import math
from contextlib import contextmanager
from functools import partial
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from lightgbm import LGBMClassifier

from backend.app import main
from backend.app.inference import FEATURE_COUNT, MODEL_DIR, FraudInferenceService


@pytest.fixture(scope="module")
def model():
    columns = ["TransactionAmt", "TransactionHour"] + [f"x{i}" for i in range(FEATURE_COUNT - 2)]
    frame = pd.DataFrame(np.zeros((60, FEATURE_COUNT), dtype="float32"), columns=columns)
    frame["TransactionAmt"] = np.repeat([0, 100, 200], 20).astype("float32")
    labels = [0] * 28 + [1] * 32
    return LGBMClassifier(
        n_estimators=6, min_child_samples=2, random_state=42, n_jobs=1, verbosity=-1
    ).fit(frame, labels)


def probability(model, features):
    row = pd.DataFrame([features], columns=model.feature_name_, dtype="float32")
    return float(model.predict_proba(row)[0, 1])


@pytest.fixture(scope="module")
def artifacts(tmp_path_factory, model):
    folder = tmp_path_factory.mktemp("api-model")
    # Choose a reproducible equality case for the probability >= threshold rule.
    threshold = probability(model, {"TransactionAmt": 200})
    metadata = {
        "model_type": "LightGBM",
        "feature_columns": model.feature_name_,
        "best_iteration": model.best_iteration_,
        "threshold": threshold,
    }
    joblib.dump(model, folder / "lightgbm_model.joblib")
    (folder / "lightgbm_metadata.json").write_text(json.dumps(metadata), encoding="utf-8")
    return folder


@contextmanager
def api_client(folder, **options):
    # Redirect only artifact lookup. Entering TestClient starts the actual app lifespan.
    with pytest.MonkeyPatch.context() as patch:
        factory = FraudInferenceService if folder == MODEL_DIR else partial(FraudInferenceService, folder)
        patch.setattr(main, "FraudInferenceService", factory)
        patch.setattr(main.app, "openapi_schema", None)
        with TestClient(main.app, **options) as client:
            yield client


@pytest.fixture(scope="module")
def client(artifacts):
    with api_client(artifacts) as active:
        yield active


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/json"
    assert response.json() == {"status": "ok", "model_loaded": True}


def test_model_info(client, model):
    response = client.get("/model/info")
    assert response.status_code == 200
    assert response.json() == {
        "model_type": "LightGBM",
        "feature_count": 412,
        "best_iteration": model.best_iteration_,
        "threshold": probability(model, {"TransactionAmt": 200}),
    }


def test_explain_matches_predict_and_reconciles(client, model):
    features = dict.fromkeys(reversed(model.feature_name_), None)
    features["TransactionAmt"] = 200
    body = {"features": features}
    result = client.post("/explain", json=body).json()
    assert client.post("/predict", json=body).json().items() <= result.items()
    assert result["is_fraud"] and result["contributions"][0]["feature"] == "TransactionAmt"
    values = [row["shap_value"] for row in result["contributions"]]
    assert 1 <= len(values) <= 10 and sorted(values, key=abs, reverse=True) == values
    margin = result["base_value"] + sum(values) + result["other_contributions"]
    assert margin == pytest.approx(result["raw_score"])
    assert 1 / (1 + math.exp(-margin)) == pytest.approx(result["fraud_probability"])
    invalid = {"features": {**features, "TransactionHour": 24}}
    assert client.post("/explain", json=invalid).json() == client.post("/predict", json=invalid).json()


@pytest.mark.parametrize(("method", "path", "allowed"), [
    ("POST", "/health", "GET"),
    ("POST", "/model/info", "GET"),
    ("GET", "/predict", "POST"),
])
def test_wrong_method(client, method, path, allowed):
    response = client.request(method, path)
    assert response.status_code == 405
    assert allowed in response.headers["allow"].split(", ")
    assert response.json()["detail"]


def assert_prediction(response, expected, threshold):
    assert response.status_code == 200
    assert response.json() == {
        "fraud_probability": pytest.approx(expected, abs=1e-12),
        "risk_score": pytest.approx(100 * expected, abs=1e-10),
        "threshold": threshold,
        "is_fraud": expected >= threshold,
    }


@pytest.mark.parametrize("amount", [0, 100, 200])
def test_predict_matches_classifier(client, model, amount):
    features = dict.fromkeys(reversed(model.feature_name_), None)
    features["TransactionAmt"] = amount
    expected = probability(model, features)
    threshold = client.get("/model/info").json()["threshold"]
    if amount == 100:
        assert 0.5 < expected < threshold
    if amount == 200:
        assert expected == threshold
    response = client.post("/predict", json={"features": features})
    assert_prediction(response, expected, threshold)


def test_invalid_request_then_swagger_example(client, model):
    spec = client.get("/openapi.json").json()
    content = spec["paths"]["/predict"]["post"]["requestBody"]["content"]
    example = content["application/json"]["example"]
    invalid = {**example["features"], "TransactionHour": 24, "isFraud": 1}
    del invalid["TransactionAmt"]
    response = client.post("/predict", json={"features": invalid})
    assert response.status_code == 422
    errors = response.json()["detail"]
    assert {tuple(e["loc"]): e["type"] for e in errors} == {
        ("body", "features", "TransactionHour"): "less_than_equal",
        ("body", "features", "isFraud"): "extra_forbidden",
        ("body", "features", "TransactionAmt"): "missing",
    }
    assert all(e["msg"] and "input" not in e for e in errors)

    valid = client.post("/predict", json=example)
    threshold = client.get("/model/info").json()["threshold"]
    assert_prediction(valid, probability(model, example["features"]), threshold)


def test_predict_rejects_plain_text(client, model):
    payload = {"features": dict.fromkeys(model.feature_name_, 0)}
    response = client.post("/predict", content=json.dumps(payload), headers={"Content-Type": "text/plain"})
    assert response.status_code == 422
    error, = response.json()["detail"]
    assert error["loc"] == ["body"]
    assert error["msg"] and "input" not in error


def test_invalid_metadata_prevents_startup(tmp_path, artifacts):
    name = "lightgbm_metadata.json"
    metadata = json.loads((artifacts / name).read_text(encoding="utf-8"))
    metadata["threshold"] = 1.5
    (tmp_path / name).write_text(json.dumps(metadata), encoding="utf-8")
    with pytest.raises(ValueError, match="threshold"):
        with api_client(tmp_path):
            pytest.fail("Invalid model metadata must prevent startup")


def test_missing_artifacts_prevent_startup(tmp_path):
    with pytest.raises(FileNotFoundError, match="lightgbm_metadata"):
        with api_client(tmp_path):
            pytest.fail("An uninitialized model must not serve requests")


def test_inference_failure_does_not_expose_internals(artifacts, model, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("private model details")

    monkeypatch.setattr(LGBMClassifier, "predict_proba", fail)
    with api_client(artifacts, raise_server_exceptions=False) as api:
        response = api.post("/predict", json={"features": dict.fromkeys(model.feature_name_, 0)})
        assert response.status_code == 500
        assert "private model details" not in response.text
        assert api.get("/health").status_code == 200


def test_local_validation_records():
    """Optional parity check against the saved FraudX classifier and local Parquet data."""
    path = Path(__file__).resolve().parents[1] / "data/processed/model_ready/validation/part-00000.parquet"
    model_path = MODEL_DIR / "lightgbm_model.joblib"
    if not model_path.exists() or not path.exists():
        pytest.skip("Local model and validation data required")

    trained = joblib.load(model_path)
    metadata = json.loads((MODEL_DIR / "lightgbm_metadata.json").read_text(encoding="utf-8"))
    frame = pd.read_parquet(path, columns=trained.feature_name_).head(16)
    records = frame.astype(object).where(frame.notna(), None).to_dict("records")
    with api_client(MODEL_DIR) as api:
        assert api.get("/model/info").json()["threshold"] == metadata["threshold"]
        for row, score in zip(records, trained.predict_proba(frame)[:, 1], strict=True):
            result = api.post("/predict", json={"features": row})
            assert_prediction(result, float(score), metadata["threshold"])
        explained = api.post("/explain", json={"features": records[0]}).json()
        raw = trained.booster_.predict(frame.iloc[:1], pred_contrib=True, num_threads=1)[0]
        order = np.argsort(-np.abs(raw[:-1]), kind="stable")
        assert explained["base_value"] == pytest.approx(raw[-1])
        assert [c["feature"] for c in explained["contributions"]] == [
            trained.feature_name_[i] for i in order[:10] if raw[i] != 0
        ]
        assert explained["other_contributions"] == pytest.approx(raw[order[10:]].sum())
        assert explained["fraud_probability"] == pytest.approx(trained.predict_proba(frame.iloc[:1])[0, 1])
