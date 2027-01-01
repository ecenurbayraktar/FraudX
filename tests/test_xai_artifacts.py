"""Smoke tests for FraudX Stage 8 explainability outputs.

Place this file at tests/test_xai_artifacts.py and run:
    python -m pytest tests/test_xai_artifacts.py -v
"""

import json
from pathlib import Path

import pandas as pd
import pytest


ROOT = Path(__file__).resolve().parents[1]
METRICS = ROOT / "reports" / "metrics"
FIGURES = ROOT / "reports" / "figures"


@pytest.mark.parametrize(
    "filename",
    [
        "lightgbm_feature_importance.png",
        "shap_global_beeswarm.png",
        "shap_local_highest_score.png",
        "shap_local_lowest_score.png",
        "xai_global_comparison.png",
    ],
)
def test_xai_figures_exist_and_are_nonempty(filename):
    path = FIGURES / filename
    assert path.is_file(), f"Missing figure: {path}"
    assert path.stat().st_size > 0, f"Empty figure: {path}"


def test_gain_importance_csv():
    path = METRICS / "feature_importance.csv"
    assert path.is_file(), f"Missing report: {path}"
    df = pd.read_csv(path)
    assert {"feature", "importance_gain", "importance_percent"}.issubset(df.columns)
    assert len(df) == 412
    assert df["feature"].is_unique
    assert df["importance_gain"].notna().all()
    assert (df["importance_gain"] >= 0).all()
    assert df["importance_gain"].is_monotonic_decreasing
    assert df["importance_percent"].sum() == pytest.approx(100.0, abs=1e-5)


def test_shap_importance_csv():
    path = METRICS / "shap_global_importance.csv"
    assert path.is_file(), f"Missing report: {path}"
    df = pd.read_csv(path)
    assert {"feature", "mean_abs_shap"}.issubset(df.columns)
    assert not df.empty
    assert df["feature"].is_unique
    assert df["mean_abs_shap"].notna().all()
    assert (df["mean_abs_shap"] >= 0).all()


@pytest.mark.parametrize("filename", ["shap_local_examples.json", "xai_summary.json"])
def test_xai_json_is_valid(filename):
    path = METRICS / filename
    if filename == "shap_local_examples.json" and not path.exists():
        pytest.skip("Optional local validation examples are excluded from Git")
    assert path.is_file(), f"Missing report: {path}"
    with path.open(encoding="utf-8") as f:
        data = json.load(f)
    assert isinstance(data, (dict, list))
    assert len(data) > 0
