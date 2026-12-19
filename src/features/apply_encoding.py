
import json
from pathlib import Path

import pyarrow.parquet as pq

from src.features.encoding import FrequencyEncoder


ROOT = Path(__file__).resolve().parents[2]

INPUT_DIR = ROOT / "data" / "processed" / "features"
OUTPUT_DIR = ROOT / "data" / "processed" / "encoded"

MAPPING_PATH = (
    ROOT / "artifacts" / "features" / "frequency_mappings.json"
)

SPLITS = ["train", "validation", "holdout"]


def load_encoder():
    mappings = json.loads(
        MAPPING_PATH.read_text(encoding="utf-8")
    )

    encoder = FrequencyEncoder(list(mappings.keys()))
    encoder.mappings = mappings
    encoder.fitted = True

    return encoder


def run():
    encoder = load_encoder()

    for split in SPLITS:
        input_path = INPUT_DIR / split
        output_path = OUTPUT_DIR / split

        output_path.mkdir(parents=True, exist_ok=True)

        files = sorted(input_path.glob("part-*.parquet"))

        if not files:
            raise ValueError(f"No files found for {split}")

        for file in files:
            df = pq.read_table(file).to_pandas()

            encoded = encoder.transform(df)

            output_file = output_path / file.name

            encoded.to_parquet(
                output_file,
                index=False,
            )

        print(f"{split}: {len(files)} files encoded")

    print("Frequency Encoding completed successfully.")


if __name__ == "__main__":
    run()
