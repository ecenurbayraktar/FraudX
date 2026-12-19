
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq


ROOT = Path(__file__).resolve().parents[2]

FEATURE_DIR = ROOT / "data" / "processed" / "features"
ENCODED_DIR = ROOT / "data" / "processed" / "encoded"

MAPPING_PATH = (
    ROOT / "artifacts" / "features" / "frequency_mappings.json"
)

SPLITS = ["train", "validation", "holdout"]


def validate():
    mappings = json.loads(
        MAPPING_PATH.read_text(encoding="utf-8")
    )

    all_ids = set()

    for split in SPLITS:
        files = sorted(
            (ENCODED_DIR / split).glob("part-*.parquet")
        )

        if not files:
            raise ValueError(f"No encoded files: {split}")

        expected_ids = set(
            pd.read_parquet(
                FEATURE_DIR / f"{split}_ids.parquet",
                columns=["TransactionID"],
            )["TransactionID"]
        )

        observed_ids = set()
        row_count = 0

        for file in files:
            df = pq.read_table(file).to_pandas()
            row_count += len(df)

            ids = df["TransactionID"].tolist()

            assert len(ids) == len(set(ids)), (
                f"Duplicate IDs in {file.name}"
            )
            assert observed_ids.isdisjoint(ids), (
                f"Repeated IDs across files in {split}"
            )

            observed_ids.update(ids)

            for col, mapping in mappings.items():
                encoded_col = f"{col}_freq"

                assert encoded_col in df.columns

                actual = df[encoded_col].to_numpy()

                expected = (
                    df[col]
                    .map(mapping)
                    .fillna(0.0)
                    .to_numpy()
                )

                np.testing.assert_allclose(
                    actual,
                    expected,
                    rtol=1e-6,
                    atol=1e-7,
                )

                assert np.isfinite(actual).all()
                assert ((actual >= 0) & (actual <= 1)).all()

        assert observed_ids == expected_ids, (
            f"TransactionID mismatch in {split}"
        )

        assert all_ids.isdisjoint(observed_ids), (
            f"Cross-split overlap: {split}"
        )

        all_ids.update(observed_ids)

        print(f"{split}: {row_count:,} rows validated")

    assert len(all_ids) == 590540

    print("All encoded datasets validated successfully.")


if __name__ == "__main__":
    validate()
