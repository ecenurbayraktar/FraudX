
from pathlib import Path

import pyarrow.parquet as pq


ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "data" / "processed" / "model_ready"

EXPECTED_ROWS = {
    "train": 413378,
    "validation": 88581,
    "holdout": 88581,
}


def validate():
    reference_schema = None

    for split, expected_rows in EXPECTED_ROWS.items():
        files = sorted(
            (BASE / split).glob("part-*.parquet")
        )

        if not files:
            raise ValueError(f"No files found: {split}")

        total_rows = 0

        for file in files:
            pf = pq.ParquetFile(file)
            total_rows += pf.metadata.num_rows

            schema = pf.schema_arrow

            if reference_schema is None:
                reference_schema = schema
            else:
                assert schema.equals(reference_schema), (
                    f"Schema mismatch: {file}"
                )

            assert "isFraud" in schema.names
            assert "TransactionID" not in schema.names

        assert total_rows == expected_rows, (
            f"{split}: expected {expected_rows}, got {total_rows}"
        )

        print(
            f"{split}: {total_rows:,} rows, "
            f"{len(reference_schema.names)} columns validated"
        )

    print("All model-ready datasets validated successfully.")


if __name__ == "__main__":
    validate()
