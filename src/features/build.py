
import pandas as pd


EXCLUDED_COLUMNS = {
    "TransactionID",
    "TransactionDT",
    "isFraud",
}


def create_missing_features(df: pd.DataFrame) -> pd.DataFrame:
    result = df.copy()

    feature_columns = [
        col for col in result.columns
        if col not in EXCLUDED_COLUMNS
        and col not in {
            "missing_count",
            "missing_ratio",
            "has_device_info",
        }
    ]

    if not feature_columns:
        raise ValueError("No feature columns available")

    result["missing_count"] = (
        result[feature_columns].isna().sum(axis=1)
    )

    result["missing_ratio"] = (
        result["missing_count"] / len(feature_columns)
    )

    if "DeviceInfo" in result.columns:
        result["has_device_info"] = (
            result["DeviceInfo"].notna().astype("int8")
        )

    return result

import numpy as np


def create_numerical_features(df: pd.DataFrame) -> pd.DataFrame:
    result = df.copy()

    if "TransactionAmt" not in result.columns:
        raise ValueError("TransactionAmt column is missing")

    if "TransactionDT" not in result.columns:
        raise ValueError("TransactionDT column is missing")

    if (result["TransactionAmt"].dropna() < 0).any():
        raise ValueError("TransactionAmt contains negative values")

    result["TransactionAmt_log"] = np.log1p(
        result["TransactionAmt"]
    )

    result["TransactionHour"] = (
        (result["TransactionDT"] // 3600) % 24
    ).astype("Int8")

    return result
