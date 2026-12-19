
import pandas as pd


class FrequencyEncoder:
    def __init__(self, columns):
        self.columns = list(columns)
        self.mappings = {}
        self.fitted = False

    def fit(self, df: pd.DataFrame):
        missing = set(self.columns) - set(df.columns)

        if missing:
            raise ValueError(f"Missing columns: {missing}")

        if df.empty:
            raise ValueError("Cannot fit on empty data")

        self.mappings = {}

        for col in self.columns:
            frequencies = (
                df[col]
                .value_counts(normalize=True, dropna=True)
            )

            self.mappings[col] = frequencies.to_dict()

        self.fitted = True
        return self

    def transform(self, df: pd.DataFrame):
        if not self.fitted:
            raise RuntimeError("Encoder must be fitted first")

        missing = set(self.columns) - set(df.columns)

        if missing:
            raise ValueError(f"Missing columns: {missing}")

        result = df.copy()

        for col in self.columns:
            result[f"{col}_freq"] = (
                result[col]
                .map(self.mappings[col])
                .fillna(0.0)
                .astype("float32")
            )

        return result

    def fit_transform(self, df: pd.DataFrame):
        return self.fit(df).transform(df)
