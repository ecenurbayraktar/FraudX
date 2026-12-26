"""Score the temporal holdout. Use --write to persist scores and open review alerts."""

import argparse
import json
import os
from pathlib import Path

import pandas as pd
import psycopg
from dotenv import load_dotenv

from backend.app.inference import FraudInferenceService


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "processed"


def score_holdout(service: FraudInferenceService, data: Path = DATA) -> pd.DataFrame:
    """Read IDs with their features, never by position from a separate dataset."""
    files = sorted((data / "encoded" / "holdout").glob("part-*.parquet"))
    if not files:
        raise FileNotFoundError("No encoded holdout partitions")
    keys = ["TransactionID", "TransactionDT"]
    expected = pd.read_parquet(data / "features" / "holdout_ids.parquet", columns=keys)
    features = list(service.feature_columns)
    if set(features).intersection([*keys, "isFraud"]):
        raise ValueError("Model features contain an identifier, timestamp or label")

    results = []
    for path in files:
        frame = pd.read_parquet(path, columns=keys + features)
        rows = frame[keys + ["TransactionAmt"]].copy()
        rows["probability"] = service.predict_batch(frame[features])
        results.append(rows)

    scores = pd.concat(results, ignore_index=True)
    for table in (scores, expected):
        if table[keys].isna().any().any() or not table["TransactionID"].is_unique:
            raise ValueError("Missing transaction keys or duplicate transaction IDs")
    if len(scores) != len(expected) or not pd.MultiIndex.from_frame(scores[keys]).isin(
        pd.MultiIndex.from_frame(expected)
    ).all():
        raise ValueError("Scored transactions do not match the temporal holdout")
    return scores


def setup_schema(conn):
    """Install scoring objects once before scoring an existing warehouse."""
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(731901)")
        cur.execute((ROOT / "sql/ddl/05_create_scoring.sql").read_text(encoding="utf-8"))


def persist(conn, scores, version, threshold):
    """Write one atomic batch, serialized with the existing warehouse loader."""
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(731901)")
        cur.execute("""
            CREATE TEMP TABLE incoming_scores (
                transaction_id bigint PRIMARY KEY,
                transaction_dt bigint NOT NULL,
                transaction_amt double precision,
                probability double precision NOT NULL CHECK (probability BETWEEN 0 AND 1)
            ) ON COMMIT DROP
        """)
        columns = ["TransactionID", "TransactionDT", "TransactionAmt", "probability"]
        with cur.copy("COPY incoming_scores FROM STDIN") as stream:
            for tid, dt, amount, p in scores[columns].itertuples(index=False, name=None):
                stream.write_row((int(tid), int(dt), None if pd.isna(amount) else float(amount), float(p)))

        cur.execute("""
            SELECT count(*) FROM incoming_scores i
            LEFT JOIN dw.fact_transaction t USING (transaction_id)
            WHERE t.dataset_split IS DISTINCT FROM 'train'
               OR t.transaction_dt IS DISTINCT FROM i.transaction_dt
               OR t.transaction_amt IS DISTINCT FROM i.transaction_amt
        """)
        unmatched = cur.fetchone()[0]
        if unmatched:
            raise ValueError(f"{unmatched} transactions do not match the warehouse")

        cur.execute("""
            INSERT INTO dw.fact_risk_score (transaction_id, model_version, fraud_probability, threshold)
            SELECT transaction_id, %s, probability, %s FROM incoming_scores
            ON CONFLICT (transaction_id, model_version) DO NOTHING
        """, (version, threshold))
        inserted = cur.rowcount
        cur.execute("""
            SELECT count(*) FROM incoming_scores i
            JOIN dw.fact_risk_score s USING (transaction_id)
            WHERE s.model_version = %s
              AND (s.threshold <> %s OR abs(s.fraud_probability - i.probability) > 1e-12
                   OR s.is_flagged <> (i.probability >= s.threshold))
        """, (version, threshold))
        if cur.fetchone()[0]:
            raise ValueError("Stored scores disagree with the same model version")

        cur.execute("""
            INSERT INTO dw.fact_alert (transaction_id, model_version, reason)
            SELECT s.transaction_id, s.model_version, 'threshold_reached'
            FROM dw.fact_risk_score s JOIN incoming_scores i USING (transaction_id)
            WHERE s.model_version = %s AND s.is_flagged
              AND NOT EXISTS (
                  SELECT 1 FROM dw.fact_alert a
                  WHERE a.transaction_id = s.transaction_id AND a.model_version = s.model_version
              )
            ON CONFLICT (transaction_id, model_version) DO NOTHING
        """, (version,))
        alerts = cur.rowcount
        cur.execute("DROP TABLE pg_temp.incoming_scores")
        return {"scores_inserted": inserted, "alerts_inserted": alerts}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Persist in the FraudX warehouse")
    parser.add_argument("--port", type=int, help="Override the local PostgreSQL port")
    args = parser.parse_args()
    service = FraudInferenceService()
    scores = score_holdout(service)
    report = {
        "split": "holdout",
        "model_version": service.model_version,
        "threshold": service.threshold,
        "transactions": len(scores),
        "flagged": int((scores["probability"] >= service.threshold).sum()),
        "dry_run": not args.write,
    }
    if args.write:
        load_dotenv(ROOT / ".env")
        options = {"port": args.port} if args.port is not None else {}
        with psycopg.connect(os.environ["FRAUDX_DATABASE_URL"], **options) as conn:
            if conn.info.dbname != "fraudx_dw":
                raise ValueError("Expected the fraudx_dw warehouse")
            setup_schema(conn)
            report.update(persist(conn, scores, service.model_version, service.threshold))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
