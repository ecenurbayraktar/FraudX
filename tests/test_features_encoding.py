
import pandas as pd
import pytest

from src.features.encoding import FrequencyEncoder


def test_frequency_encoding():
    train = pd.DataFrame({
        "DeviceType": [
            "mobile", "mobile", "desktop", "mobile"
        ]
    })

    validation = pd.DataFrame({
        "DeviceType": ["mobile", "desktop", "tablet", None]
    })

    encoder = FrequencyEncoder(["DeviceType"])

    train_encoded = encoder.fit_transform(train)
    val_encoded = encoder.transform(validation)

    assert train_encoded["DeviceType_freq"].tolist() == [
        0.75, 0.75, 0.25, 0.75
    ]

    assert val_encoded["DeviceType_freq"].tolist() == [
        0.75, 0.25, 0.0, 0.0
    ]


def test_encoder_requires_fit():
    encoder = FrequencyEncoder(["DeviceType"])

    df = pd.DataFrame({
        "DeviceType": ["mobile"]
    })

    with pytest.raises(RuntimeError):
        encoder.transform(df)


def test_missing_column():
    encoder = FrequencyEncoder(["DeviceType"])

    df = pd.DataFrame({
        "ProductCD": ["W", "C"]
    })

    with pytest.raises(ValueError):
        encoder.fit(df)
