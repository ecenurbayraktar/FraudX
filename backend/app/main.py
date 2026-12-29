"""Run from the repository root with python -m uvicorn backend.app.main:app."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel

from .alerts import router as alert_router
from .analytics import router as analytics_router
from .explanations import router as explanation_router
from .inference import FraudInferenceService
from .transactions import router as transaction_router
from .validation import PredictionRequest, build_feature_model, validation_error_handler


class Health(BaseModel):
    status: str
    model_loaded: bool


class ModelInfo(BaseModel):
    model_type: str
    feature_count: int
    best_iteration: int
    threshold: float


class Prediction(BaseModel):
    fraud_probability: float
    risk_score: float
    threshold: float
    is_fraud: bool


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail startup if the trusted model and metadata cannot be loaded together.
    service = FraudInferenceService()
    feature_model = build_feature_model(service.feature_columns)
    schema = app.openapi()
    properties = schema["components"]["schemas"]["PredictionRequest"]["properties"]
    properties["features"] = feature_model.model_json_schema()
    # Keep the runnable Swagger example in sync with the trained feature names.
    features = {name: 100.0 if name == "TransactionAmt" else 0.0 for name in service.feature_columns}
    for path in ("/predict", "/explain"):
        body = schema["paths"][path]["post"]["requestBody"]
        body["content"]["application/json"]["example"] = {"features": features}
    yield {"service": service, "feature_model": feature_model}


app = FastAPI(
    title="FraudX Fraud Detection API",
    version="0.5.0",
    description="Score transactions, review stored alerts and monitor warehouse metrics.",
    lifespan=lifespan,
)


app.add_exception_handler(RequestValidationError, validation_error_handler)
app.include_router(alert_router)
app.include_router(analytics_router)
app.include_router(explanation_router)
app.include_router(transaction_router)


@app.get("/health", tags=["Service"])
async def health(request: Request) -> Health:
    """Check that the API has started with a loaded model."""
    return Health(status="ok", model_loaded=request.state.service is not None)


@app.get("/model/info", tags=["Model"])
async def model_info(request: Request) -> ModelInfo:
    """Return the active classifier's training iteration, feature count and threshold."""
    return ModelInfo(**request.state.service.model_info())


@app.post("/predict", tags=["Model"])
def predict(payload: PredictionRequest, request: Request) -> Prediction:
    """Supply all 412 named, preprocessed features. Use null for missing values.

    Every key is required. Send finite numbers without quotes. At least one
    value must be non-null. HTTP 422 lists invalid fields in detail[].loc
    and gives correction instructions in detail[].msg.

    The synthetic example is ready to execute. The risk score is 100 times the
    model probability. A probability at or above the stored threshold
    flags the transaction for review.
    """
    features = payload.validated_features(request.state.feature_model)
    return Prediction(**request.state.service.predict(features))
