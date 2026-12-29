import json

import numpy as np

from src.models import validation_report


def test_only_aggregate_metrics_saved(monkeypatch, tmp_path):
    monkeypatch.setattr(validation_report, "METRICS", tmp_path)
    validation_report.save_validation("logistic", [1, 1, 0, 0], np.array([0.7, 0.1, 0.5, 0.2]))
    result = json.loads((tmp_path / "logistic_validation.json").read_text())
    assert result["dataset"] == "validation" and result["rows"] == 4 and result["fraud"] == 2
    assert result["confusion_matrix"] == dict(tn=1, fp=1, fn=1, tp=1)
    assert result["roc_auc"] == 0.5
    assert "probabilities" not in result
