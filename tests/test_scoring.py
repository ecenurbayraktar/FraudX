"""Batch inference, identity alignment and optional PostgreSQL integration."""

import os
from types import SimpleNamespace

import pandas as pd
import psycopg
import pytest

from src.scoring.batch import persist, score_holdout, setup_schema


@pytest.fixture
def encoded(tmp_path):
    folder = tmp_path / "encoded" / "holdout"
    folder.mkdir(parents=True)
    (tmp_path / "features").mkdir()
    frame = pd.DataFrame({
        "TransactionID": [20, 10],
        "TransactionDT": [100, 100],
        "TransactionAmt": [90.0, 30.0],
        "isFraud": [0, 1],
    })
    frame.to_parquet(folder / "part-00000.parquet", index=False)
    frame.iloc[::-1].to_parquet(tmp_path / "features/holdout_ids.parquet", index=False)
    return frame


def predict(frame):
    assert list(frame.columns) == ["TransactionAmt"]
    return frame["TransactionAmt"] / 100


SERVICE = SimpleNamespace(feature_columns=("TransactionAmt",), predict_batch=predict)


def test_scoring_keeps_ids_with_features(tmp_path, encoded):
    result = score_holdout(SERVICE, tmp_path)
    assert result.set_index("TransactionID").probability.to_dict() == {20: 0.9, 10: 0.3}
    assert "isFraud" not in result


@pytest.mark.parametrize("problem", ["duplicate", "wrong_time", "missing_id", "incomplete"])
def test_rejects_inconsistent_holdout(tmp_path, encoded, problem):
    if problem == "duplicate":
        encoded.loc[0, "TransactionID"] = 10
    elif problem == "wrong_time":
        encoded.loc[0, "TransactionDT"] = 101
    elif problem == "missing_id":
        encoded["TransactionID"] = [None, 10]
    else:
        encoded = encoded.iloc[:1]
    encoded.to_parquet(tmp_path / "encoded/holdout/part-00000.parquet", index=False)
    with pytest.raises(ValueError):
        score_holdout(SERVICE, tmp_path)


def test_postgres_score_history_and_review(tmp_path, encoded):
    url = os.getenv("FRAUDX_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Requires a dedicated empty fraudx_test database")
    scores = score_holdout(SERVICE, tmp_path)
    with psycopg.connect(url) as db, db.transaction(force_rollback=True):
        assert db.info.dbname == "fraudx_test"
        db.execute("CREATE SCHEMA dw")
        db.execute("CREATE SCHEMA analytics")
        db.execute("""
            CREATE TABLE dw.fact_transaction (
                transaction_id bigint PRIMARY KEY, transaction_dt bigint,
                transaction_amt double precision, dataset_split text
            )
        """)
        insert = "INSERT INTO dw.fact_transaction VALUES (10,100,30,'train'),(20,100,90,'train')"
        db.execute(insert)
        setup_schema(db)
        assert persist(db, scores, "v1", 0.9) == {"scores_inserted": 2, "alerts_inserted": 1}
        assert db.execute("SELECT transaction_id, risk_score FROM analytics.alert_queue").fetchall() == [(20, 90.0)]
        db.execute("UPDATE dw.fact_alert SET status = 'closed', analyst_note = 'reviewed'")
        assert persist(db, scores, "v1", 0.9) == {"scores_inserted": 0, "alerts_inserted": 0}
        assert db.execute("SELECT count(*) FROM analytics.alert_queue").fetchone() == (0,)
        assert db.execute("SELECT status, analyst_note FROM dw.fact_alert").fetchone() == ("closed", "reviewed")

        assert persist(db, scores, "v2", 0.3) == {"scores_inserted": 2, "alerts_inserted": 2}
        with pytest.raises(ValueError, match="disagree"):
            persist(db, scores, "v1", 0.5)
        with pytest.raises(ValueError, match="warehouse"):
            persist(db, scores.assign(TransactionDT=999), "bad", 0.5)

        # A warehouse reload can temporarily remove and restore the same IDs.
        db.execute("DELETE FROM dw.fact_transaction")
        db.execute(insert)
        db.execute("SET CONSTRAINTS ALL IMMEDIATE")
        assert db.execute("SELECT count(*) FROM dw.fact_risk_score").fetchone() == (4,)
        assert db.execute("SELECT count(*) FROM analytics.alert_queue").fetchone() == (2,)
