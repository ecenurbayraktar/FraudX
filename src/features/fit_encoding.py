
import json
from pathlib import Path

import pyarrow.parquet as pq

from src.features.encoding import FrequencyEncoder


ROOT = Path(__file__).resolve().parents[2]

TRAIN_DIR = ROOT / "data" / "processed" / "features" / "train"

ARTIFACT_DIR = ROOT / "artifacts" / "features"

CATEGORICAL_COLUMNS = [
    "ProductCD",
    "card4",
    "card6",
    "DeviceType",
    "P_emaildomain",
    "R_emaildomain",
]


def run():
    import pandas as pd

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    frames = []

    files = sorted(TRAIN_DIR.glob("part-*.parquet"))

    if not files:
        raise ValueError("No training feature files found")

    for file in files:
        table = pq.read_table(
            file,
            columns=CATEGORICAL_COLUMNS,
        )

        frames.append(table.to_pandas())

    train = pd.concat(frames, ignore_index=True)

    encoder = FrequencyEncoder(CATEGORICAL_COLUMNS)
    encoder.fit(train)

    output = ARTIFACT_DIR / "frequency_mappings.json"

    output.write_text(
        json.dumps(encoder.mappings, indent=2),
        encoding="utf-8",
    )

    print("Frequency mappings saved:", output)

    for col in CATEGORICAL_COLUMNS:
        print(col, ":", len(encoder.mappings[col]), "categories")


if __name__ == "__main__":
    run()
