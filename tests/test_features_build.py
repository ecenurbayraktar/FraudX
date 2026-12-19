
import pandas as pd

from src.features.build import create_missing_features


def test_missing_features():
    df = pd.DataFrame({
        "TransactionID": [1, 2, 3],
        "TransactionDT": [100, 200, 300],
        "isFraud": [0, 1, 0],
        "TransactionAmt": [100.0, None, 50.0],
        "DeviceInfo": ["Windows", None, "Android"],
        "ProductCD": ["W", "C", None],
    })

    result = create_missing_features(df)

    assert result["missing_count"].tolist() == [0, 2, 1]

    assert result["missing_ratio"].tolist() == [
        0.0,
        2 / 3,
        1 / 3,
    ]

    assert result["has_device_info"].tolist() == [1, 0, 1]

    assert result["isFraud"].equals(df["isFraud"])
    assert result["TransactionID"].equals(df["TransactionID"])

import numpy as np

from src.features.build import create_numerical_features


def test_numerical_features():
    df = pd.DataFrame({
        "TransactionID": [1, 2, 3],
        "TransactionDT": [0, 3600, 7200],
        "TransactionAmt": [0.0, 99.0, 999.0],
        "isFraud": [0, 1, 0],
    })

    result = create_numerical_features(df)

    expected_log = np.log1p([0.0, 99.0, 999.0])

    np.testing.assert_allclose(
        result["TransactionAmt_log"],
        expected_log,
    )

    assert result["TransactionHour"].tolist() == [0, 1, 2]

    assert result["isFraud"].equals(df["isFraud"])
