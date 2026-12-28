"""Only aggregate source file checks may be published to the dashboard."""

from frontend.scripts.export_data import source_quality


def test_source_audit_joins_by_name_and_limits_output(tmp_path):
    (tmp_path / "primary_key_validation.csv").write_text(
        "dataset,total_records,missing_ids,duplicate_ids,private_column\n"
        "train_transaction.csv,100,0,1,hidden\n"
        "test_identity.csv,20,1,0,hidden\n"
        "sample_submission.csv,20,1,0,hidden\n", encoding="utf-8",
    )
    (tmp_path / "missing_value_summary.csv").write_text(
        "dataset,total_columns,columns_with_missing,columns_above_50_percent\n"
        "test_identity.csv,30,12,2\n"
        "train_transaction.csv,45,21,5\n"
        "sample_submission.csv,5,3,1\n", encoding="utf-8",
    )
    train, test = source_quality(tmp_path)
    assert train == {
        "dataset": "train_transaction.csv", "total_records": 100, "missing_ids": 0,
        "duplicate_ids": 1, "total_columns": 45, "columns_with_missing": 21,
        "columns_above_50_percent": 5,
    }
    assert test["dataset"] == "test_identity.csv" and test["missing_ids"] == 1
    assert test["columns_with_missing"] == 12
