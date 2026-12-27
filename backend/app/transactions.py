"""Browse warehouse transactions independently of the alert queue."""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query
from pydantic import BaseModel, Field

from .alerts import PageFilters, SortKey, Status, warehouse

router = APIRouter(tags=["Transactions"], responses={503: {"description": "Warehouse unavailable"}})
Band = Literal["low", "medium", "high", "unscored"]


class TransactionFilters(PageFilters):
    transaction_id: int | None = Field(default=None, gt=0, le=2**63 - 1)
    risk: Band | Literal["scored"] | None = None
    label: Literal["fraud", "legitimate", "unknown"] | None = None
    prediction: Literal["flagged", "not_flagged"] | None = None
    sort_by: SortKey = "transaction_id"


class Transaction(BaseModel):
    transaction_id: int
    transaction_dt: int
    transaction_amt: float | None
    is_fraud: bool | None
    is_flagged: bool | None
    risk_score: float | None
    risk_level: Band
    model_version: str | None


class TransactionDetail(Transaction):
    dataset_split: str
    product_cd: str | None
    device_type: str | None
    has_identity: bool
    fraud_probability: float | None
    threshold: float | None
    scored_at: datetime | None
    alert_id: int | None
    alert_status: Status | None


class TransactionPage(BaseModel):
    items: list[Transaction]
    total: int
    limit: int
    offset: int


# Frozen validation policy "Recall >= 80%" for the current release. High always
# follows the stored decision, including for historical model thresholds.
MEDIUM_FROM = 0.24928012302846916
SCORE_FIELDS = f"""
    transaction_id, model_version, fraud_probability, threshold, risk_score, is_flagged, scored_at,
    CASE WHEN is_flagged THEN 'high'
         WHEN fraud_probability >= {MEDIUM_FROM}::float8 THEN 'medium'
         ELSE 'low' END AS band
"""
LATEST = f"""
    LEFT JOIN (
        SELECT DISTINCT ON (transaction_id) {SCORE_FIELDS}
        FROM dw.fact_risk_score
        ORDER BY transaction_id, scored_at DESC, model_version DESC
    ) s ON s.transaction_id = t.transaction_id
"""
ONE_SCORE = f"""
    LEFT JOIN LATERAL (
        SELECT {SCORE_FIELDS}
        FROM dw.fact_risk_score
        WHERE transaction_id = t.transaction_id
        ORDER BY scored_at DESC, model_version DESC LIMIT 1
    ) s ON true
"""
FIELDS = """
    t.transaction_id, t.transaction_dt, t.transaction_amt, t.is_fraud,
    s.is_flagged, s.risk_score, coalesce(s.band, 'unscored') AS risk_level, s.model_version
"""
SOURCE = " FROM dw.fact_transaction t "


@router.get("/transactions")
def list_transactions(filters: Annotated[TransactionFilters, Query()]) -> TransactionPage:
    """Return one row per transaction. Filter after selecting its latest stored decision."""
    conditions, values = filters.search_conditions()
    if filters.transaction_id is not None:
        conditions.append("t.transaction_id = %s")
        values.append(filters.transaction_id)
    if filters.label:
        conditions.append({"fraud": "t.is_fraud = 1", "legitimate": "t.is_fraud = 0",
                           "unknown": "t.is_fraud IS NULL"}[filters.label])
    if filters.risk == "scored":
        conditions.append("s.transaction_id IS NOT NULL")
    elif filters.risk == "unscored":
        conditions.append("s.transaction_id IS NULL")
    elif filters.risk:
        conditions.append("s.band = %s")
        values.append(filters.risk)
    if filters.prediction:
        conditions.append("s.is_flagged = %s")
        values.append(filters.prediction == "flagged")

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    needs_score = filters.risk or filters.prediction
    count_source = SOURCE + (LATEST if needs_score else "")
    order = filters.order_by("t.transaction_id")
    paging = " LIMIT %s OFFSET %s"
    if needs_score or filters.sort_by == "risk_score":
        page = SOURCE + LATEST + where + order + paging
    else:
        # Page first so ordinary browsing looks up at most 100 scores.
        page = " FROM (SELECT t.*" + SOURCE + where + order + paging + ") t " + ONE_SCORE + order
    with warehouse() as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        total = db.execute("SELECT count(*) AS total" + count_source + where, values).fetchone()["total"]
        rows = db.execute("SELECT " + FIELDS + page, [*values, filters.limit, filters.offset]).fetchall()
    return TransactionPage(items=rows, total=total, limit=filters.limit, offset=filters.offset)


@router.get("/transactions/{id}", responses={404: {"description": "Transaction not found"}})
def get_transaction(id: Annotated[int, Path(gt=0, le=2**63 - 1)]) -> TransactionDetail:
    """Attach only the alert belonging to the displayed score version."""
    with warehouse() as db:
        row = db.execute(
            "SELECT " + FIELDS + """,
                t.dataset_split, t.has_identity, p.product_cd, d.device_type,
                s.fraud_probability, s.threshold, s.scored_at, a.alert_id, a.status AS alert_status
            """ + SOURCE + ONE_SCORE + """
            LEFT JOIN dw.dim_product p ON p.product_key = t.product_key
            LEFT JOIN dw.dim_device d ON d.device_key = t.device_key
            LEFT JOIN dw.fact_alert a ON a.transaction_id = s.transaction_id
                                     AND a.model_version = s.model_version
            WHERE t.transaction_id = %s
            """, (id,),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Transaction not found.")
    return TransactionDetail(**row)
