
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq


ROOT = Path(__file__).resolve().parents[2]

INPUT_DIR = ROOT / "data" / "processed" / "encoded"
OUTPUT_DIR = ROOT / "data" / "processed" / "model_ready"

SPLITS = ["train", "validation", "holdout"]

EXCLUDED_COLUMNS = {
    "TransactionID",
    "isFraud",
}


def prepare_model_data(df: pd.DataFrame):
    if "isFraud" not in df.columns:
        raise ValueError("Target column is missing")

    y = df["isFraud"].astype("int8")

    X = df.drop(columns=list(EXCLUDED_COLUMNS), errors="ignore")

    X = X.select_dtypes(include=["number", "bool"])

    # Keep missing values for models that support them.
    X = X.astype("float32")

    return X, y


def run():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    for split in SPLITS:
        input_files = sorted(
            (INPUT_DIR / split).glob("part-*.parquet")
        )

        if not input_files:
            raise ValueError(f"No encoded files: {split}")

        output_dir = OUTPUT_DIR / split
        output_dir.mkdir(parents=True, exist_ok=True)

        total_rows = 0

        for file in input_files:
            df = pq.read_table(file).to_pandas()

            X, y = prepare_model_data(df)

            result = X.copy()
            result["isFraud"] = y

            result.to_parquet(
                output_dir / file.name,
                index=False,
            )

            total_rows += len(result)

        print(f"{split}: {total_rows:,} rows prepared")

    print("Model-ready datasets created successfully.")


if __name__ == "__main__":
    run()
