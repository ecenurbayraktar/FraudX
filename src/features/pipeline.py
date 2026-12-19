
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq

from src.features.build import (
    create_missing_features,
    create_numerical_features,
)


ROOT = Path(__file__).resolve().parents[2]

INPUT_DIR = ROOT / "data" / "processed" / "etl" / "train"
OUTPUT_DIR = ROOT / "data" / "processed" / "features"

BATCH_SIZE = 10000


def load_split_ids():
    split_mapping = {}

    for split in ["train", "validation", "holdout"]:
        path = OUTPUT_DIR / f"{split}_ids.parquet"

        df = pd.read_parquet(
            path,
            columns=["TransactionID"],
        )

        split_mapping[split] = set(df["TransactionID"])

    return split_mapping


def run():
    split_mapping = load_split_ids()

    for split in split_mapping:
        (OUTPUT_DIR / split).mkdir(
            parents=True,
            exist_ok=True,
        )

    counters = {
        "train": 0,
        "validation": 0,
        "holdout": 0,
    }

    files = sorted(INPUT_DIR.glob("part-*.parquet"))

    if not files:
        raise ValueError("No input Parquet files found")

    for file in files:
        parquet_file = pq.ParquetFile(file)

        for batch in parquet_file.iter_batches(
            batch_size=BATCH_SIZE
        ):
            df = batch.to_pandas()

            df = create_missing_features(df)
            df = create_numerical_features(df)

            for split, ids in split_mapping.items():
                part = df[
                    df["TransactionID"].isin(ids)
                ]

                if part.empty:
                    continue

                output = (
                    OUTPUT_DIR
                    / split
                    / f"part-{counters[split]:05d}.parquet"
                )

                part.to_parquet(
                    output,
                    index=False,
                )

                counters[split] += 1

    print("Feature Engineering completed.")

    for split, count in counters.items():
        print(f"{split}: {count} files")


if __name__ == "__main__":
    run()
