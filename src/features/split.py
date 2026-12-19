
from pathlib import Path

import pandas as pd
import pyarrow.dataset as ds


ROOT = Path(__file__).resolve().parents[2]
INPUT_DIR = ROOT / "data" / "processed" / "etl" / "train"
OUTPUT_DIR = ROOT / "data" / "processed" / "features"


def temporal_split(df):
    required = {"TransactionID", "TransactionDT", "isFraud"}
    missing = required - set(df.columns)

    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    if df["TransactionDT"].isna().any():
        raise ValueError("TransactionDT contains missing values")

    df = df.sort_values(
        ["TransactionDT", "TransactionID"]
    ).reset_index(drop=True)

    n = len(df)
    train_end = int(n * 0.70)
    val_end = int(n * 0.85)

    train = df.iloc[:train_end].copy()
    val = df.iloc[train_end:val_end].copy()
    holdout = df.iloc[val_end:].copy()

    return train, val, holdout


def run():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Read only the columns needed for splitting.
    dataset = ds.dataset(INPUT_DIR, format="parquet")

    df = dataset.to_table(
        columns=["TransactionID", "TransactionDT", "isFraud"]
    ).to_pandas()

    train, val, holdout = temporal_split(df)

    for name, part in [
        ("train", train),
        ("validation", val),
        ("holdout", holdout),
    ]:
        output = OUTPUT_DIR / f"{name}_ids.parquet"
        part.to_parquet(output, index=False)

        print(f"{name}: {len(part):,} rows")

    print("Temporal split completed successfully.")


if __name__ == "__main__":
    run()
