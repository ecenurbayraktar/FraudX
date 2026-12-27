"""PostgreSQL-backed alert review and dashboard metrics."""

import os
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal, Self

import psycopg
from dotenv import dotenv_values
from fastapi import APIRouter, HTTPException, Path as PathParam, Query
from psycopg.rows import dict_row
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError


router = APIRouter(responses={503: {"description": "Warehouse unavailable"}})
Status = Literal["open", "in_review", "closed"]
AlertId = Annotated[int, PathParam(gt=0, le=2**63 - 1)]
Version = Annotated[str, Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_.-]+$")]
Risk = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


SortKey = Literal["transaction_id", "transaction_dt", "transaction_amt", "risk_score"]


class PageFilters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    q: str | None = Field(default=None, pattern=r"^[0-9]{1,19}$")
    sort_by: SortKey = "risk_score"
    order: Literal["asc", "desc"] = "desc"
    limit: int = Field(default=25, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=2**31 - 1)

    def search_conditions(self) -> tuple[list[str], list]:
        if self.q:
            return ["t.transaction_id::text LIKE %s"], ["%" + self.q + "%"]
        return [], []

    def order_by(self, tie_breaker: str) -> str:
        column = {
            "transaction_id": "t.transaction_id", "transaction_dt": "t.transaction_dt",
            "transaction_amt": "t.transaction_amt", "risk_score": "s.risk_score",
        }[self.sort_by]
        direction = "ASC" if self.order == "asc" else "DESC"
        order = f" ORDER BY {column} {direction}"
        if self.sort_by in {"transaction_amt", "risk_score"}:
            order += " NULLS LAST"
        return order if column == tie_breaker else order + ", " + tie_breaker


class AlertFilters(PageFilters):
    status: Status | None = None
    transaction_id: int | None = Field(default=None, gt=0, le=2**63 - 1)
    model_version: Version | None = None
    min_risk_score: Risk | None = None
    max_risk_score: Risk | None = None
    below_risk_score: Risk | None = None

    @model_validator(mode="after")
    def valid_bounds(self) -> Self:
        low, high = self.min_risk_score, self.max_risk_score
        if low is not None and high is not None and low > high:
            raise PydanticCustomError("risk_range", "Minimum risk skoru maksimumu aşamaz.")
        return self


class AlertUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    status: Status | None = None
    analyst_note: str | None = Field(default=None, min_length=1, max_length=2000)

    @field_validator("status", "analyst_note")
    @classmethod
    def require_value(cls, value):
        if value is None or "\x00" in value:
            raise PydanticCustomError("invalid_update", "Alanı kaldırın veya geçerli bir değer girin.")
        return value

    @model_validator(mode="after")
    def require_change(self) -> Self:
        if not self.model_fields_set:
            raise PydanticCustomError("empty_update", "status veya analyst_note alanını gönderin.")
        return self


class Alert(BaseModel):
    alert_id: int
    transaction_id: int
    model_version: str
    status: Status
    reason: str
    created_at: datetime
    transaction_amt: float | None
    transaction_dt: int
    risk_score: float


class AlertDetail(Alert):
    fraud_probability: float
    threshold: float
    scored_at: datetime
    analyst_note: str | None


class AlertPage(BaseModel):
    items: list[Alert]
    total: int
    limit: int
    offset: int


class Overview(BaseModel):
    total_transactions: int
    scored_transactions: int
    total_scores: int
    average_risk_score: float | None
    total_alerts: int
    open_alerts: int
    in_review_alerts: int
    closed_alerts: int
    alert_rate: float | None


@contextmanager
def warehouse():
    # Prediction remains available even when PostgreSQL is offline.
    url = os.getenv("FRAUDX_DATABASE_URL") or dotenv_values(ENV_FILE).get("FRAUDX_DATABASE_URL")
    if not url:
        raise HTTPException(503, "Veri ambarı bağlantısı yapılandırılmadı.")
    try:
        with psycopg.connect(url, row_factory=dict_row, connect_timeout=4) as db:
            yield db
    except (psycopg.OperationalError, psycopg.errors.UndefinedTable,
            psycopg.errors.InvalidSchemaName) as exc:
        raise HTTPException(503, "Veri ambarına erişilemiyor veya skor tabloları hazır değil.") from exc


FIELDS = """
    a.alert_id, a.transaction_id, a.model_version, a.status, a.reason, a.created_at,
    t.transaction_amt, t.transaction_dt, s.risk_score
"""
TABLES = """
    FROM dw.fact_alert a
    JOIN dw.fact_risk_score s USING (transaction_id, model_version)
    JOIN dw.fact_transaction t USING (transaction_id)
"""
NOT_FOUND = {404: {"description": "Alert not found"}}


def read_alert(db, alert_id: int) -> AlertDetail:
    row = db.execute(
        "SELECT " + FIELDS + ", s.fraud_probability, s.threshold, s.scored_at, a.analyst_note "
        + TABLES + " WHERE a.alert_id = %s", (alert_id,)
    ).fetchone()
    if not row:
        raise HTTPException(404, "Uyarı bulunamadı.")
    return AlertDetail(**row)


@router.get("/alerts", tags=["Alerts"])
def list_alerts(filters: Annotated[AlertFilters, Query()]) -> AlertPage:
    """List all statuses, highest risk first. Risk bounds are inclusive."""
    conditions, values = filters.search_conditions()
    for predicate, value in (
        ("a.status = %s", filters.status),
        ("a.transaction_id = %s", filters.transaction_id),
        ("a.model_version = %s", filters.model_version),
        ("s.risk_score >= %s", filters.min_risk_score),
        ("s.risk_score <= %s", filters.max_risk_score),
        ("s.risk_score < %s", filters.below_risk_score),
    ):
        if value is not None:
            conditions.append(predicate)
            values.append(value)
    source = TABLES + (" WHERE " + " AND ".join(conditions) if conditions else "")
    with warehouse() as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        total = db.execute("SELECT count(*) AS total " + source, values).fetchone()["total"]
        rows = db.execute(
            "SELECT " + FIELDS + source + filters.order_by("a.alert_id") + " LIMIT %s OFFSET %s",
            [*values, filters.limit, filters.offset],
        ).fetchall()
    return AlertPage(items=rows, total=total, limit=filters.limit, offset=filters.offset)


@router.get("/alerts/{id}", tags=["Alerts"], responses=NOT_FOUND)
def get_alert(id: AlertId) -> AlertDetail:
    """Return the transaction, model decision and accumulated analyst notes."""
    with warehouse() as db:
        return read_alert(db, id)


@router.patch("/alerts/{id}", tags=["Alerts"], responses=NOT_FOUND)
def update_alert(id: AlertId, changes: AlertUpdate) -> AlertDetail:
    """Change status, append a note, or do both atomically. Repeated notes are appended again."""
    with warehouse() as db:
        # Append against the locked row so concurrent reviewers cannot overwrite one another.
        db.execute("""
            UPDATE dw.fact_alert
            SET status = coalesce(%(status)s, status),
                analyst_note = CASE WHEN %(note)s::text IS NULL THEN analyst_note
                    ELSE concat_ws(chr(10), nullif(analyst_note, ''), %(note)s::text) END
            WHERE alert_id = %(id)s
        """, {"status": changes.status, "note": changes.analyst_note, "id": id})
        return read_alert(db, id)


@router.get("/analytics/overview", tags=["Analytics"])
def overview(model_version: Annotated[Version | None, Query()] = None) -> Overview:
    """Summarize stored scores and alerts. Total warehouse transactions span all versions."""
    with warehouse() as db:
        row = db.execute("""
            SELECT (SELECT count(*) FROM dw.fact_transaction) AS total_transactions,
                   count(DISTINCT s.transaction_id) AS scored_transactions,
                   count(*) AS total_scores,
                   avg(s.risk_score) AS average_risk_score,
                   count(a.alert_id) AS total_alerts,
                   count(*) FILTER (WHERE a.status = 'open') AS open_alerts,
                   count(*) FILTER (WHERE a.status = 'in_review') AS in_review_alerts,
                   count(*) FILTER (WHERE a.status = 'closed') AS closed_alerts,
                   count(a.alert_id)::float8 / nullif(count(*), 0) AS alert_rate
            FROM dw.fact_risk_score s
            LEFT JOIN dw.fact_alert a USING (transaction_id, model_version)
            WHERE %(version)s::text IS NULL OR s.model_version = %(version)s
        """, {"version": model_version}).fetchone()
    return Overview(**row)
