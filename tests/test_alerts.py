"""Alert HTTP contracts and optional integration with a dedicated empty PostgreSQL database."""

import os
from pathlib import Path
from types import SimpleNamespace

import psycopg
import pytest
from fastapi.testclient import TestClient

from backend.app import alerts, main
from backend.app.transactions import MEDIUM_FROM
from src.scoring.batch import setup_schema


@pytest.fixture(scope="module")
def client():
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(main, "FraudInferenceService", lambda: SimpleNamespace(feature_columns=("x",)))
        patch.setattr(main.app, "openapi_schema", None)
        with TestClient(main.app) as api:
            yield api


@pytest.fixture
def offline(client, monkeypatch, tmp_path):
    monkeypatch.delenv("FRAUDX_DATABASE_URL", raising=False)
    monkeypatch.setattr(alerts, "ENV_FILE", tmp_path / "missing.env")
    return client


@pytest.mark.parametrize("url", [
    "/transactions/0", "/transactions/abc", "/transactions?risk=normal", "/transactions?q=%25",
    "/transactions?order=bad", "/transactions?sort_by=amount", "/transactions?limit=101",
    "/transactions?offset=-1", "/transactions?prediction=unknown", "/transactions?label=bad",
    "/transactions?bad=1", "/alerts?sort_by=wrong", "/alerts?below_risk_score=-1",
    "/alerts/0", "/alerts/abc", "/alerts?status=pending", "/alerts?limit=101",
    "/alerts?offset=-1", "/alerts?min_risk_score=-1", "/alerts?max_risk_score=101",
    "/alerts?min_risk_score=95&max_risk_score=10", "/alerts?transaction_id=0",
    "/alerts?unexpected=1", "/analytics/overview?model_version=!",
])
def test_invalid_filter(offline, url):
    response = offline.get(url)
    assert response.status_code == 422
    assert "features" not in response.json()["detail"][0]["msg"]


@pytest.mark.parametrize("payload", [
    {}, {"status": "invalid"}, {"status": None}, {"analyst_note": None},
    {"analyst_note": "   "}, {"analyst_note": "x" * 2001}, {"analyst_note": "a\x00b"},
    {"status": "closed", "risk_score": 100},
])
def test_invalid_patch(offline, payload):
    response = offline.patch("/alerts/1", json=payload)
    assert response.status_code == 422
    assert "input" not in response.json()["detail"][0]


def test_warehouse_unavailable(offline):
    for path in ("/transactions", "/transactions/10", "/alerts", "/alerts/1", "/analytics/overview",
                 "/analytics/trends", "/analytics/segments", "/analytics/quality", "/analytics/errors"):
        assert offline.get(path).status_code == 503
    assert offline.patch("/alerts/1", json={"status": "closed"}).status_code == 503
    assert offline.get("/health").status_code == 200


@pytest.fixture
def warehouse_api(client, monkeypatch):
    url = os.getenv("FRAUDX_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Requires a dedicated empty fraudx_test database")
    monkeypatch.setenv("FRAUDX_DATABASE_URL", url)
    with psycopg.connect(url, autocommit=True) as db:
        if db.info.dbname != "fraudx_test":
            pytest.fail("Refusing to use a non-test database")
        # Both schemas must be new. Commit the fixtures for separate HTTP connections.
        with db.transaction():
            db.execute("CREATE SCHEMA dw")
            db.execute("CREATE SCHEMA analytics")
            ddl = Path(__file__).resolve().parents[1] / "sql" / "ddl"
            for name in ("02_create_dimensions.sql", "03_create_facts.sql"):
                db.execute((ddl / name).read_text(encoding="utf-8"))
            db.execute("""
                INSERT INTO dw.dim_relative_time DEFAULT VALUES;
                INSERT INTO dw.dim_card_profile DEFAULT VALUES;
                INSERT INTO dw.dim_product (product_cd) VALUES ('W');
                INSERT INTO dw.dim_device (device_type) VALUES ('mobile');
                INSERT INTO dw.dim_email_domain DEFAULT VALUES;
                INSERT INTO dw.fact_transaction
                    (transaction_id, transaction_dt, transaction_amt, dataset_split, is_fraud,
                     has_identity, relative_time_key, product_key, card_profile_key, device_key,
                     payer_email_key, recipient_email_key)
                VALUES (10, 1, 10, 'train', 0, 1, 1, 1, 1, 1, 1, 1),
                       (20, 2, 40, 'train', 1, 1, 1, 1, 1, 1, 1, 1),
                       (30, 3, NULL, 'test', NULL, 0, 1, 1, 1, 1, 1, 1)
            """)
            setup_schema(db)
            db.execute("""
                INSERT INTO dw.fact_risk_score
                    (transaction_id, model_version, fraud_probability, threshold)
                VALUES (10, 'v1', 0.75, 0.7), (20, 'v1', 0.25, 0.7), (10, 'v2', 0.95, 0.7);
                INSERT INTO dw.fact_alert (transaction_id, model_version, reason)
                VALUES (10, 'v1', 'threshold_reached'), (10, 'v2', 'threshold_reached')
            """)
        try:
            yield client
        finally:
            with db.transaction():
                db.execute("DROP VIEW analytics.alert_queue")
                db.execute("DROP TABLE dw.fact_alert, dw.fact_risk_score, dw.fact_transaction")
                db.execute("""
                    DROP TABLE dw.etl_run_log, dw.dim_relative_time, dw.dim_card_profile,
                               dw.dim_product, dw.dim_device, dw.dim_email_domain
                """)
                db.execute("DROP SCHEMA analytics, dw")


def test_filter_and_paginate(warehouse_api):
    api = warehouse_api
    first = api.get("/alerts?limit=1").json()
    assert first["total"] == 2
    assert [item["alert_id"] for item in first["items"]] == [2]
    assert "analyst_note" not in first["items"][0]
    assert api.get("/alerts?offset=1").json()["items"][0]["alert_id"] == 1
    assert api.get("/alerts?offset=2").json() == {"total": 2, "items": [], "limit": 25, "offset": 2}
    query = "status=open&transaction_id=10&min_risk_score=75&max_risk_score=75&model_version=v1"
    filtered = api.get("/alerts?" + query).json()
    assert filtered["total"] == 1 and filtered["items"][0]["model_version"] == "v1"
    assert api.get("/alerts?transaction_id=20").json()["total"] == 0


def test_review_notes_and_dashboard(warehouse_api):
    api = warehouse_api
    assert api.get("/alerts/99").status_code == 404
    assert api.patch("/alerts/99", json={"status": "closed"}).status_code == 404
    assert api.get("/alerts/1").json()["threshold"] == 0.7
    payload = {"status": "in_review", "analyst_note": "  İlk inceleme  "}
    changed = api.patch("/alerts/1", json=payload)
    assert changed.status_code == 200 and changed.json()["analyst_note"] == "İlk inceleme"
    assert api.get("/analytics/overview").json()["in_review_alerts"] == 1
    noted = api.patch("/alerts/1", json={"analyst_note": "Kontrol edildi"})
    assert noted.json()["status"] == "in_review"
    assert api.patch("/alerts/1", json={"status": "closed"}).status_code == 200
    assert api.get("/alerts/1").json()["analyst_note"] == "İlk inceleme\nKontrol edildi"
    assert api.get("/alerts?status=closed").json()["total"] == 1
    assert api.get("/alerts?status=open").json()["total"] == 1
    assert api.get("/analytics/overview").json() == {
        "total_transactions": 3, "scored_transactions": 2, "total_scores": 3,
        "average_risk_score": 65, "total_alerts": 2, "open_alerts": 1,
        "in_review_alerts": 0, "closed_alerts": 1, "alert_rate": pytest.approx(2 / 3),
    }
    assert api.get("/analytics/overview?model_version=v1").json()["alert_rate"] == 0.5
    empty = api.get("/analytics/overview?model_version=unknown").json()
    assert empty["total_scores"] == 0 and empty["alert_rate"] is None
    assert empty["average_risk_score"] is None


def test_transactions_include_unscored_and_missed_fraud(warehouse_api):
    api = warehouse_api
    page = api.get("/transactions?sort_by=risk_score").json()
    assert page["total"] == 3
    assert [row["transaction_id"] for row in page["items"]] == [10, 20, 30]
    assert [row["risk_level"] for row in page["items"]] == ["high", "medium", "unscored"]
    assert api.get("/transactions?risk=scored").json()["total"] == 2
    assert api.get("/transactions?risk=high&q=1").json()["total"] == 1
    missed = api.get("/transactions?label=fraud&prediction=not_flagged").json()
    assert [row["transaction_id"] for row in missed["items"]] == [20]
    assert api.get("/transactions?risk=unscored&prediction=not_flagged").json()["total"] == 0
    assert api.get("/transactions?risk=unscored&label=unknown").json()["total"] == 1
    unknown = api.get("/transactions/30").json()
    assert unknown["risk_level"] == "unscored" and unknown["dataset_split"] == "test"
    assert all(unknown[key] is None for key in (
        "alert_id", "alert_status", "is_fraud", "is_flagged", "threshold", "risk_score", "model_version",
    ))
    assert api.get("/transactions/99").status_code == 404
    assert api.get("/transactions?offset=3").json()["items"] == []
    for order, ids in [("asc", [10, 20, 30]), ("desc", [20, 10, 30])]:
        for offset, expected in enumerate(ids):
            result = api.get(f"/transactions?sort_by=transaction_amt&order={order}&limit=1&offset={offset}")
            assert result.json()["items"][0]["transaction_id"] == expected


def test_latest_version_before_filter_and_matching_alert(warehouse_api):
    api = warehouse_api
    # Both v1 and v2 have the same timestamp. Version breaks the tie.
    detail = api.get("/transactions/10").json()
    assert detail["model_version"] == "v2" and detail["alert_id"] == 2
    assert detail["product_cd"] == "W" and detail["device_type"] == "mobile"
    assert detail["is_fraud"] is False and detail["is_flagged"] is True
    with psycopg.connect(os.environ["FRAUDX_TEST_DATABASE_URL"]) as db:
        db.execute("""
            INSERT INTO dw.fact_risk_score
                (transaction_id, model_version, fraud_probability, threshold, scored_at)
            VALUES (10, 'a', 0, 0.7, now() + interval '1 day')
        """)
    item = api.get("/transactions?risk=low&transaction_id=10").json()["items"][0]
    assert item["risk_score"] == 0 and item["is_flagged"] is False
    assert api.get("/transactions?risk=high").json()["total"] == 0
    assert api.get("/transactions/10").json()["alert_id"] is None
    assert api.get("/alerts?order=asc&q=1").json()["items"][0]["alert_id"] == 1
    assert api.get("/alerts?below_risk_score=95").json()["total"] == 1
    assert api.get("/alerts?q=20").json()["total"] == 0


def test_risk_boundaries_and_stable_ties(warehouse_api):
    with psycopg.connect(os.environ["FRAUDX_TEST_DATABASE_URL"]) as db:
        db.execute("""
            INSERT INTO dw.fact_risk_score
                (transaction_id, model_version, fraud_probability, threshold, scored_at)
            VALUES (10, 'new', %s, 0.7, now() + interval '1 day'),
                   (20, 'new', %s, 0.7, now() + interval '1 day'),
                   (30, 'new', 0.7, 0.7, now() + interval '1 day')
        """, (MEDIUM_FROM, MEDIUM_FROM))
    result = warehouse_api.get("/transactions?risk=medium&sort_by=risk_score&limit=1&offset=1").json()
    assert result["total"] == 2 and result["items"][0]["transaction_id"] == 20
    high = warehouse_api.get("/transactions?risk=high&label=unknown").json()
    assert high["items"][0]["is_flagged"] is True


def test_labeled_analytics_and_latest_scores(warehouse_api):
    api = warehouse_api
    with psycopg.connect(os.environ["FRAUDX_TEST_DATABASE_URL"]) as db:
        db.execute("UPDATE dw.fact_transaction SET transaction_dt = 90000 WHERE transaction_id = 20")
    trends = api.get("/analytics/trends").json()
    assert trends["total"] == dict(transactions=2, fraud_count=1, fraud_rate=0.5,
                                   total_amount=50, fraud_amount=40)
    for key in ("daily", "hourly"):
        assert [r["period"] for r in trends[key]] == [0, 1]
        assert [r["fraud_rate"] for r in trends[key]] == [0, 1]
    segments = api.get("/analytics/segments").json()
    for rows in segments.values():
        assert sum(r["transactions"] for r in rows) == 2
        assert sum(r["fraud_count"] for r in rows) == 1
    assert segments["payer_domain"][0]["name"] == "Unknown"
    assert segments["product"][0]["name"] == "W"
    assert segments["device"][0]["name"] == "mobile"
    assert [r["name"] for r in segments["amount"]] == ["Under 25", "25 to <50"]
    assert {r["name"]: r["fraud_count"] for r in segments["risk"]} == {"high": 0, "medium": 1}


def test_quality_load_reconciliation(warehouse_api):
    api = warehouse_api
    quality = api.get("/analytics/quality").json()
    assert quality["matches_last_load"] is None and quality["loads"] == []
    train, test = quality["splits"]
    assert train["transactions"] == train["identity_matches"] == train["labeled"] == 2
    assert test["labeled"] == test["identity_matches"] == test["duplicate_ids"] == 0
    assert test["missing_amount"] == test["missing_payer_domain"] == 1
    with psycopg.connect(os.environ["FRAUDX_TEST_DATABASE_URL"], autocommit=True) as db:
        db.execute("INSERT INTO dw.etl_run_log(train_rows, test_rows) VALUES (2, 1)")
        assert api.get("/analytics/quality").json()["matches_last_load"] is True
        db.execute("INSERT INTO dw.etl_run_log(train_rows, test_rows) VALUES (1, 2)")
    result = api.get("/analytics/quality").json()
    assert result["matches_last_load"] is False
    assert [load["run_id"] for load in result["loads"]] == [2, 1]


def test_no_labels_or_scores(warehouse_api):
    with psycopg.connect(os.environ["FRAUDX_TEST_DATABASE_URL"], autocommit=True) as db:
        db.execute("DELETE FROM dw.fact_alert")
        db.execute("DELETE FROM dw.fact_risk_score")
        db.execute("UPDATE dw.fact_transaction SET transaction_amt = NULL")
        groups = warehouse_api.get("/analytics/segments").json()
        assert groups["risk"][0]["name"] == "unscored"
        assert groups["amount"][0]["total_amount"] is None
        db.execute("DELETE FROM dw.fact_transaction WHERE dataset_split = 'train'")
    assert not any(warehouse_api.get("/analytics/segments").json().values())
    trends = warehouse_api.get("/analytics/trends").json()
    assert trends["daily"] == trends["hourly"] == []
    assert trends["total"]["fraud_rate"] is None and trends["total"]["transactions"] == 0


def test_error_analysis_excludes_missing_labels_and_counts_each_id_once(warehouse_api):
    result = warehouse_api.get("/analytics/errors").json()
    assert result["total"] == dict(product=None, tp=0, tn=0, fp=1, fn=1,
                                   false_positive_rate=1, false_negative_rate=1)
    assert result["products"] == [{**result["total"], "product": "W"}]
    with psycopg.connect(os.environ["FRAUDX_TEST_DATABASE_URL"]) as db:
        db.execute("""
            INSERT INTO dw.fact_risk_score
                (transaction_id, model_version, fraud_probability, threshold, scored_at)
            VALUES (10, 'new', 0.1, 0.7, now() + interval '1 day'),
                   (30, 'new', 0.9, 0.7, now() + interval '1 day')
        """)
        db.execute("DELETE FROM dw.fact_risk_score WHERE transaction_id = 20")
    total = warehouse_api.get("/analytics/errors").json()["total"]
    assert total == dict(product=None, tp=0, tn=1, fp=0, fn=0,
                         false_positive_rate=0, false_negative_rate=None)


def test_stored_explanations_require_matching_features_and_scores(warehouse_api, monkeypatch, tmp_path):
    import pandas as pd
    from backend.app import explanations

    # The fixture's inference stub accepts only this tiny model schema.
    service = warehouse_api.app_state["service"]
    monkeypatch.setattr(service, "feature_columns", ("TransactionAmt", "x"))
    monkeypatch.setattr(service, "model_version", "v2", raising=False)
    monkeypatch.setattr(service, "threshold", 0.7, raising=False)
    monkeypatch.setattr(explanations, "HOLDOUT", tmp_path)
    result = dict(fraud_probability=0.95, risk_score=95, is_fraud=True, threshold=0.7,
                  model_version="v2", raw_score=2.94, base_value=0, other_contributions=0,
                  contributions=[{"feature": "x", "shap_value": 2.94}])

    def explain(features):
        assert features == {"TransactionAmt": 10, "x": 3}
        return result

    monkeypatch.setattr(service, "explain", explain, raising=False)
    route = "/transactions/10/explanation"
    assert warehouse_api.get("/transactions/30/explanation").status_code == 404
    assert warehouse_api.get(route + "?model_version=v1").status_code == 409
    assert warehouse_api.get(route).status_code == 404
    frame = pd.DataFrame([dict(TransactionID=10, TransactionDT=1, TransactionAmt=10, x=3, isFraud=0)])
    frame.to_parquet(tmp_path / "part-0.parquet")
    assert warehouse_api.get(route).json() == result
    assert warehouse_api.get(route + "?model_version=v2").json() == result
    result["fraud_probability"] = 0.8
    assert warehouse_api.get(route).status_code == 409
    frame.to_parquet(tmp_path / "part-1.parquet")
    assert warehouse_api.get(route).status_code == 409
    assert "Ambiguous" in warehouse_api.get(route).json()["detail"]
