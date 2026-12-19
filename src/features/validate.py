
from pathlib import Path

import pyarrow.parquet as pq
import pyarrow.dataset as ds
import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "data" / "processed" / "features"

SPLITS = ["train", "validation", "holdout"]

REQUIRED_FEATURES = {
    "missing_count",
    "missing_ratio",
    "has_device_info",
}


def validate():
    all_ids = set()
    total_rows = 0

    for split in SPLITS:
        split_dir = BASE / split
        files = sorted(split_dir.glob("part-*.parquet"))

        if not files:
            raise ValueError(f"No feature files: {split}")

        dataset = ds.dataset(files, format="parquet")

        actual_rows = dataset.count_rows()

        expected = pq.read_table(
            BASE / f"{split}_ids.parquet",
            columns=["TransactionID"],
        ).num_rows

        assert actual_rows == expected, (
            f"{split}: expected {expected}, got {actual_rows}"
        )

        schema = set(dataset.schema.names)
        assert REQUIRED_FEATURES.issubset(schema)

        ids = dataset.to_table(
            columns=["TransactionID"]
        ).column("TransactionID").to_pylist()

        assert len(ids) == len(set(ids)), (
            f"Duplicate TransactionID in {split}"
        )

        assert all_ids.isdisjoint(ids), (
            f"Overlap detected in {split}"
        )

        all_ids.update(ids)
        total_rows += actual_rows

        print(
            f"{split}: {actual_rows:,} rows validated"
        )

    assert total_rows == 590540

    print("All feature datasets validated successfully.")


if __name__ == "__main__":
    validate()
