"""Pydantic validation for the named features produced by the FraudX pipeline."""

from typing import Annotated, Any, Self

import numpy as np
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, create_model, model_validator
from pydantic_core import PydanticCustomError


FLOAT32_MAX = float(np.finfo(np.float32).max)
MAX_ERRORS = 10


class FeatureValues(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

    @model_validator(mode="after")
    def require_observation(self) -> Self:
        if all(value is None for _, value in self):
            raise PydanticCustomError("all_null", "En az bir özellik sayısal değer içermeli.")
        return self


def feature_field(name: str):
    """Mirror src/features/build.py, encoding.py and the ETL indicator columns."""
    if name in {"has_identity", "has_device_info"}:
        return Field(ge=0, le=1, multiple_of=1)
    if name == "TransactionHour":
        return Field(ge=0, le=23, multiple_of=1)
    if name == "missing_count":
        return Field(ge=0, le=FLOAT32_MAX, multiple_of=1)
    if name == "missing_ratio" or name.endswith("_freq"):
        return Field(ge=0, le=1)
    if name in {"TransactionAmt", "TransactionAmt_log"}:
        return Field(ge=0, le=FLOAT32_MAX)
    return Field(ge=-FLOAT32_MAX, le=FLOAT32_MAX)


def build_feature_model(columns: tuple[str, ...]) -> type[FeatureValues]:
    # Required keys, nullable values. Compile once, using the active model's schema.
    return create_model(
        "TransactionFeatures",
        __base__=FeatureValues,
        **{name: (Annotated[float, feature_field(name)] | None, ...) for name in columns},
    )


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    features: dict[str, Any]

    def validated_features(self, schema: type[FeatureValues]) -> dict[str, float | None]:
        try:
            return schema.model_validate(self.features).model_dump()
        except ValidationError as exc:
            errors = exc.errors(include_input=False, include_url=False)
            for error in errors:
                error["loc"] = ("body", "features", *error["loc"])
            raise RequestValidationError(errors) from exc


def error_message(error: dict) -> str:
    kind, loc = error["type"], error["loc"]
    if kind == "missing":
        if len(loc) == 1:
            return "İstek gövdesi eksik. features içeren bir JSON nesnesi gönderin."
        if len(loc) == 2:
            return "features alanı zorunludur."
        return "Bu özellik zorunludur. Değer bilinmiyorsa null gönderin."
    if kind == "extra_forbidden":
        return "Bu alan tanımlı değil. Alan adını kontrol edin veya alanı kaldırın."
    if kind == "json_invalid":
        return "Geçersiz JSON. Tırnakları, virgülleri ve parantezleri kontrol edin."
    if kind == "dict_type":
        return "features alanını özellik adları ve değerlerinden oluşan bir JSON nesnesi olarak gönderin."
    if kind in {"model_type", "model_attributes_type"}:
        return "İstek gövdesi features içeren bir JSON nesnesi olmalı."
    if kind == "float_type":
        return "Sayı veya null gönderin. Metin ve mantıksal değerler kabul edilmez."
    if kind == "finite_number":
        return "Sonlu bir sayı gönderin. Eksik değer için null kullanın."
    if kind == "all_null":
        return error["msg"]
    if kind in {"greater_than_equal", "less_than_equal", "multiple_of"}:
        name = loc[-1]
        if name == "TransactionHour":
            return "Saat 0 ile 23 arasında bir tam sayı olmalı."
        if name in {"has_identity", "has_device_info"}:
            return "Yalnızca 0 veya 1 gönderin."
        if name == "missing_ratio" or name.endswith("_freq"):
            return "Oran 0 ile 1 arasında olmalı."
        if name == "missing_count":
            return "Eksik değer sayısı negatif olmayan bir tam sayı olmalı."
        if kind == "greater_than_equal" and name in {"TransactionAmt", "TransactionAmt_log"}:
            return "İşlem tutarı ve logaritması negatif olamaz."
        return "Değer float32 aralığını aşıyor. Daha küçük bir mutlak değer gönderin."
    return "Alanı ve veri türünü kontrol edin."


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Never echo submitted transaction values. Bound long lists of missing fields.
    errors = exc.errors()
    errors.sort(key=lambda error: error["type"] == "missing")
    detail = [
        {"loc": error["loc"], "type": error["type"], "msg": error_message(error)}
        for error in errors[:MAX_ERRORS]
    ]
    if len(errors) > MAX_ERRORS:
        detail.append({
            "loc": ["body"],
            "type": "error_limit",
            "msg": f"Toplam {len(errors)} hata var. İlk {MAX_ERRORS} hata gösterildi. "
                   "Alanları /docs sayfasındaki örnekle karşılaştırın.",
        })
    return JSONResponse(status_code=422, content={"detail": detail})
