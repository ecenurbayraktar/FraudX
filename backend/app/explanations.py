"""On-demand explanations for new inputs and reproducible warehouse decisions."""

from pathlib import Path
from typing import Annotated

import numpy as np
import pyarrow.parquet as pq
from fastapi import APIRouter, HTTPException, Path as PathParam, Query, Request
from pydantic import BaseModel

from .alerts import Version, warehouse
from .transactions import ONE_SCORE
from .validation import PredictionRequest

router = APIRouter(tags=["Explanations"])
HOLDOUT = Path(__file__).resolve().parents[2] / "data/processed/encoded/holdout"


class Contribution(BaseModel):
    feature: str
    shap_value: float


class Explanation(BaseModel):
    fraud_probability: float
    risk_score: float
    threshold: float
    is_fraud: bool
    model_version: str
    base_value: float
    raw_score: float
    other_contributions: float
    contributions: list[Contribution]


@router.post("/explain")
def explain(payload: PredictionRequest, request: Request) -> Explanation:
    """Score a new record and return the ten largest absolute SHAP effects in log-odds."""
    features = payload.validated_features(request.state.feature_model)
    return Explanation(**request.state.service.explain(features))


def read_features(transaction_id, columns):
    # First scan just the ID column. Materialize model inputs from a single partition.
    match = None
    try:
        for path in sorted(HOLDOUT.glob("part-*.parquet")):
            with pq.ParquetFile(path) as partition:
                ids = partition.read(columns=["TransactionID"])["TransactionID"].to_numpy()
                indices = np.flatnonzero(ids == transaction_id)
                if not len(indices):
                    continue
                if match is not None or len(indices) != 1:
                    raise HTTPException(409, "Ambiguous transaction ID in encoded data.")
                fields = ["TransactionID", "TransactionDT", *columns]
                match = partition.read(columns=fields).slice(int(indices[0]), 1).to_pylist()[0]
                if set(match) != set(fields):
                    raise HTTPException(409, "Feature schema differs from the active model.")
    except (OSError, KeyError, ValueError, IndexError) as exc:
        raise HTTPException(503, "Encoded holdout features are unavailable.") from exc
    if match is None:
        raise HTTPException(404, "No encoded holdout record for this transaction.")
    return match


@router.get("/transactions/{id}/explanation", responses={
    404: {"description": "No stored decision or encoded record"},
    409: {"description": "Version or data mismatch"},
    503: {"description": "Warehouse or encoded features unavailable"},
})
def stored_explanation(request: Request, id: Annotated[int, PathParam(gt=0, le=2**63 - 1)],
                       model_version: Annotated[Version | None, Query()] = None) -> Explanation:
    """Explain the latest decision, or the exact version referenced by an alert."""
    service = request.state.service
    join = ONE_SCORE if model_version is None else """
        JOIN dw.fact_risk_score s ON s.transaction_id = t.transaction_id AND s.model_version = %s
    """
    params = (id,) if model_version is None else (model_version, id)
    with warehouse() as db:
        score = db.execute("""
            SELECT t.transaction_dt, t.transaction_amt, s.fraud_probability,
                   s.model_version, s.threshold, s.is_flagged
            FROM dw.fact_transaction t
        """ + join + " WHERE t.transaction_id = %s", params).fetchone()
    if not score or not score["model_version"]:
        raise HTTPException(404, "No stored decision for this transaction and version.")
    if score["model_version"] != service.model_version or score["threshold"] != service.threshold:
        raise HTTPException(409, "The stored decision uses a different model or threshold.")
    features = read_features(id, service.feature_columns)
    if (features.pop("TransactionID") != id or features.pop("TransactionDT") != score["transaction_dt"]
            or features["TransactionAmt"] != score["transaction_amt"]):
        raise HTTPException(409, "Encoded record differs from the warehouse transaction.")
    result = service.explain(features)
    if (abs(result["fraud_probability"] - score["fraud_probability"]) > 1e-12
            or result["is_fraud"] != score["is_flagged"]):
        raise HTTPException(409, "The active model could not reproduce the stored decision.")
    return Explanation(**result)
