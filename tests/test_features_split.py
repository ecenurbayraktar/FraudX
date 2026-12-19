
import pandas as pd

from src.features.split import temporal_split


def test_split_sizes():
    df = pd.DataFrame({
        "TransactionID": range(100),
        "TransactionDT": range(100),
        "isFraud": [0, 1] * 50,
    })

    train, val, holdout = temporal_split(df)

    assert len(train) == 70
    assert len(val) == 15
    assert len(holdout) == 15


def test_no_overlap():
    df = pd.DataFrame({
        "TransactionID": range(100),
        "TransactionDT": range(100),
        "isFraud": [0, 1] * 50,
    })

    train, val, holdout = temporal_split(df)

    train_ids = set(train["TransactionID"])
    val_ids = set(val["TransactionID"])
    holdout_ids = set(holdout["TransactionID"])

    assert train_ids.isdisjoint(val_ids)
    assert train_ids.isdisjoint(holdout_ids)
    assert val_ids.isdisjoint(holdout_ids)


def test_temporal_order():
    df = pd.DataFrame({
        "TransactionID": range(100),
        "TransactionDT": range(100),
        "isFraud": [0, 1] * 50,
    })

    train, val, holdout = temporal_split(df)

    assert train["TransactionDT"].max() <= val["TransactionDT"].min()
    assert val["TransactionDT"].max() <= holdout["TransactionDT"].min()


def test_all_rows_preserved():
    df = pd.DataFrame({
        "TransactionID": range(100),
        "TransactionDT": range(100),
        "isFraud": [0, 1] * 50,
    })

    train, val, holdout = temporal_split(df)

    combined = pd.concat([train, val, holdout])

    assert len(combined) == len(df)
    assert set(combined["TransactionID"]) == set(df["TransactionID"])
