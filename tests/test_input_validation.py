"""Check the HTTP validation contract without trained artifacts or private data."""

import json
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend.app import main
from backend.app.inference import FEATURE_COUNT
from backend.app.validation import MAX_ERRORS


NAMED = (
    "TransactionAmt", "TransactionAmt_log", "TransactionHour", "has_device_info",
    "has_identity", "missing_count", "missing_ratio", "card4_freq",
)
COLUMNS = NAMED + tuple(f"x{i}" for i in range(FEATURE_COUNT - len(NAMED)))


@pytest.fixture(scope="module")
def api():
    service = Mock(feature_columns=COLUMNS)
    service.predict.return_value = {
        "fraud_probability": 0.1, "risk_score": 10, "threshold": 0.7, "is_fraud": False,
    }
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(main, "FraudInferenceService", lambda: service)
        patch.setattr(main.app, "openapi_schema", None)
        with TestClient(main.app) as client:
            yield client, service


@pytest.fixture
def invalid(api):
    client, service = api
    service.predict.reset_mock()

    def post(body):
        raw = body if isinstance(body, str) else json.dumps(body)
        response = client.post("/predict", content=raw, headers={"Content-Type": "application/json"})
        assert response.status_code == 422
        service.predict.assert_not_called()
        errors = response.json()["detail"]
        assert all(set(item) == {"loc", "type", "msg"} for item in errors)
        return errors

    return post


def test_swagger_schema_and_nullable_values(api):
    client, service = api
    spec = client.get("/openapi.json").json()
    fields = spec["components"]["schemas"]["PredictionRequest"]["properties"]["features"]
    assert set(fields["required"]) == set(COLUMNS)
    assert fields["additionalProperties"] is False
    example = spec["paths"]["/predict"]["post"]["requestBody"]["content"]["application/json"]["example"]
    assert client.post("/predict", json=example).status_code == 200
    features = dict.fromkeys(reversed(COLUMNS), None)
    features.update(TransactionAmt=0, TransactionHour=23, missing_ratio=1, has_identity=0, x0=-3.5)
    assert client.post("/predict", json={"features": features}).status_code == 200
    assert service.predict.call_args.args[0] == features


@pytest.mark.parametrize(("body", "kind"), [
    ("", "missing"), ('{"features":', "json_invalid"), ({}, "missing"),
    ({"features": []}, "dict_type"), ({"features": None}, "dict_type"),
    ({"features": {}, "isFraud": 1}, "extra_forbidden"),
    ({"features": dict.fromkeys(COLUMNS)}, "all_null"),
])
def test_invalid_body(invalid, body, kind):
    assert invalid(body)[0]["type"] == kind


@pytest.mark.parametrize(("key", "value", "message"), [
    ("TransactionAmt", -1, "negatif"),
    ("TransactionAmt_log", -1, "negatif"),
    ("TransactionHour", 24, "0 ile 23"),
    ("TransactionHour", 12.5, "tam sayı"),
    ("missing_count", -1, "tam sayı"),
    ("missing_count", 0.5, "tam sayı"),
    ("has_identity", 2, "0 veya 1"),
    ("has_device_info", 0.5, "0 veya 1"),
    ("missing_ratio", 1.01, "0 ile 1"),
    ("card4_freq", -0.1, "0 ile 1"),
    ("x0", True, "Sayı veya null"),
    ("x0", "123", "Sayı veya null"),
    ("x0", [], "Sayı veya null"),
    ("x0", float("nan"), "Sonlu"),
    ("x0", float("inf"), "Sonlu"),
    ("x0", -1e50, "float32"),
])
def test_invalid_feature(invalid, key, value, message):
    features = dict.fromkeys(COLUMNS, 0)
    features[key] = value
    error, = invalid({"features": features})
    assert error["loc"] == ["body", "features", key]
    assert message in error["msg"]


def test_reports_multiple_errors_without_echoing_input(invalid):
    features = dict.fromkeys(COLUMNS, 0)
    del features["x0"]
    features.update(TransactionID=123, TransactionAmt="private-value")
    errors = invalid({"features": features})
    assert {item["loc"][-1]: item["type"] for item in errors} == {
        "x0": "missing", "TransactionID": "extra_forbidden", "TransactionAmt": "float_type",
    }
    assert "private-value" not in str(errors)


def test_many_missing_keys_are_summarized(invalid):
    errors = invalid({"features": {}})
    assert len(errors) == MAX_ERRORS + 1
    assert errors[-1]["type"] == "error_limit"
    assert str(FEATURE_COUNT) in errors[-1]["msg"]
