"""Aggregate only. Fraud outcomes come from source labels, never alert counts."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from .alerts import warehouse
from .transactions import LATEST

router = APIRouter(prefix="/analytics", tags=["Analytics"],
                   responses={503: {"description": "Warehouse unavailable"}})


class Summary(BaseModel):
    transactions: int
    fraud_count: int
    fraud_rate: float | None
    total_amount: float | None
    fraud_amount: float | None


class Point(Summary):
    period: int


class Trends(BaseModel):
    total: Summary
    daily: list[Point]
    hourly: list[Point]


class Segment(Summary):
    name: str


class Segments(BaseModel):
    product: list[Segment]
    device: list[Segment]
    payer_domain: list[Segment]
    amount: list[Segment]
    risk: list[Segment]


class SplitQuality(BaseModel):
    split: Literal["train", "test"]
    transactions: int
    duplicate_ids: int
    labeled: int
    identity_matches: int
    missing_amount: int
    missing_product: int
    missing_device: int
    missing_payer_domain: int


class Load(BaseModel):
    run_id: int
    loaded_at: datetime
    train_rows: int
    test_rows: int


class Quality(BaseModel):
    splits: list[SplitQuality]
    loads: list[Load]
    matches_last_load: bool | None


class ErrorCounts(BaseModel):
    product: str | None
    tp: int
    tn: int
    fp: int
    fn: int
    false_positive_rate: float | None
    false_negative_rate: float | None


class ErrorAnalysis(BaseModel):
    total: ErrorCounts
    products: list[ErrorCounts]


@router.get("/errors")
def errors() -> ErrorAnalysis:
    """Only labeled and scored transactions, using the latest decision per ID."""
    with warehouse() as db:
        rows = db.execute(f"""
            WITH counts AS (
                SELECT CASE WHEN grouping(p.product_cd) = 0
                            THEN coalesce(p.product_cd, 'Unknown') END AS product,
                       count(*) FILTER (WHERE t.is_fraud = 1 AND s.is_flagged) AS tp,
                       count(*) FILTER (WHERE t.is_fraud = 0 AND NOT s.is_flagged) AS tn,
                       count(*) FILTER (WHERE t.is_fraud = 0 AND s.is_flagged) AS fp,
                       count(*) FILTER (WHERE t.is_fraud = 1 AND NOT s.is_flagged) AS fn
                FROM dw.fact_transaction t {LATEST}
                JOIN dw.dim_product p ON p.product_key = t.product_key
                WHERE t.is_fraud IS NOT NULL AND s.is_flagged IS NOT NULL
                GROUP BY GROUPING SETS ((p.product_cd), ())
            )
            SELECT *, fp::float8 / nullif(fp + tn, 0) AS false_positive_rate,
                      fn::float8 / nullif(fn + tp, 0) AS false_negative_rate
            FROM counts ORDER BY product IS NOT NULL, fp + fn DESC, product
        """).fetchall()
    return ErrorAnalysis(total=rows[0], products=rows[1:])


# All queries using these aggregates select labeled rows first. A null amount
# remains unknown, including when none of the fraud cases has a recorded amount.
MEASURES = """
    count(*) AS transactions, sum(is_fraud) AS fraud_count,
    avg(is_fraud)::float8 AS fraud_rate, sum(transaction_amt) AS total_amount,
    sum(transaction_amt) FILTER (WHERE is_fraud = 1) AS fraud_amount
"""


@router.get("/trends")
def trends() -> Trends:
    """Totals and relative day/hour profiles from the same labeled population."""
    with warehouse() as db:
        rows = db.execute(f"""
            WITH labeled AS (
                SELECT transaction_dt / 86400 AS day_no, transaction_dt / 3600 % 24 AS hour_no,
                       transaction_amt, is_fraud
                FROM dw.fact_transaction WHERE is_fraud IS NOT NULL
            )
            SELECT day_no, hour_no, {MEASURES}
            FROM labeled GROUP BY GROUPING SETS ((day_no), (hour_no), ())
            ORDER BY day_no, hour_no
        """).fetchall()
    # GROUPING SETS always emits the grand total, even in an empty warehouse.
    total = rows.pop()
    total["fraud_count"] = total["fraud_count"] or 0
    daily, hourly = [], []
    for row in rows:
        if row["day_no"] is not None:
            daily.append(Point(period=row["day_no"], **row))
        else:
            hourly.append(Point(period=row["hour_no"], **row))
    return Trends(total=Summary(**total), daily=daily, hourly=hourly)


@router.get("/segments")
def segments() -> Segments:
    """Compare labeled transactions by product, device, payer domain, amount and latest risk."""
    with warehouse() as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        rows = db.execute(f"""
            WITH labeled AS (
                SELECT p.product_cd AS product, d.device_type AS device,
                       e.email_domain AS payer_domain, t.transaction_amt, t.is_fraud,
                       coalesce(width_bucket(transaction_amt,
                           ARRAY[25,50,100,250,500,1000,2500]::float8[]), 8) AS bucket
                FROM dw.fact_transaction t
                JOIN dw.dim_product p USING (product_key)
                JOIN dw.dim_device d USING (device_key)
                JOIN dw.dim_email_domain e ON e.email_domain_key = t.payer_email_key
                WHERE t.is_fraud IS NOT NULL
            )
            SELECT CASE WHEN grouping(product) = 0 THEN 'product'
                        WHEN grouping(device) = 0 THEN 'device'
                        WHEN grouping(payer_domain) = 0 THEN 'payer_domain'
                        ELSE 'amount' END AS dimension,
                   coalesce(product, device, payer_domain, 'Unknown') AS name, bucket,
                   {MEASURES}
            FROM labeled
            GROUP BY GROUPING SETS ((product), (device), (payer_domain), (bucket))
            ORDER BY bucket, transactions DESC, name
        """).fetchall()
        # Reuse the transaction explorer's version selection and exact risk boundaries.
        risk = db.execute(f"""
            SELECT coalesce(s.band, 'unscored') AS name, {MEASURES}
            FROM dw.fact_transaction t {LATEST}
            WHERE t.is_fraud IS NOT NULL
            GROUP BY 1 ORDER BY 1
        """).fetchall()
    groups = {"product": [], "device": [], "payer_domain": [], "amount": [], "risk": risk}
    amounts = ["Under 25", "25 to <50", "50 to <100", "100 to <250", "250 to <500",
               "500 to <1,000", "1,000 to <2,500", "2,500+", "Unknown"]
    for row in rows:
        if row["dimension"] == "amount":
            row["name"] = amounts[row["bucket"]]
        groups[row["dimension"]].append(row)
    return Segments(**groups)


@router.get("/quality")
def quality() -> Quality:
    """Compare each split to the most recent committed warehouse load."""
    with warehouse() as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        splits = db.execute("""
            SELECT t.dataset_split AS split, count(*) AS transactions,
                   count(*) - count(DISTINCT t.transaction_id) AS duplicate_ids,
                   count(t.is_fraud) AS labeled, sum(t.has_identity) AS identity_matches,
                   count(*) - count(t.transaction_amt) AS missing_amount,
                   count(*) - count(p.product_cd) AS missing_product,
                   count(*) - count(d.device_type) AS missing_device,
                   count(*) - count(e.email_domain) AS missing_payer_domain
            FROM dw.fact_transaction t
            JOIN dw.dim_product p USING (product_key)
            JOIN dw.dim_device d USING (device_key)
            JOIN dw.dim_email_domain e ON e.email_domain_key = t.payer_email_key
            GROUP BY t.dataset_split ORDER BY t.dataset_split DESC
        """).fetchall()
        loads = db.execute("""
            SELECT run_id, loaded_at, train_rows, test_rows
            FROM dw.etl_run_log ORDER BY loaded_at DESC NULLS LAST, run_id DESC LIMIT 5
        """).fetchall()
    counts = {row["split"]: row["transactions"] for row in splits}
    matches = None
    if loads:
        matches = all(counts.get(split, 0) == loads[0][split + "_rows"] for split in ("train", "test"))
    return Quality(splits=splits, loads=loads, matches_last_load=matches)
