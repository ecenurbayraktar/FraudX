"""Run the built dashboard against a disposable warehouse and a synthetic classifier."""

import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
from uuid import uuid4

import joblib
from lightgbm import LGBMClassifier
import numpy as np
import pandas as pd
import psycopg

from backend.app.inference import FEATURE_COUNT, FraudInferenceService
from src.scoring.batch import persist, score_holdout


ROOT = Path(__file__).resolve().parents[1]


def prepare_fixture(folder: Path) -> FraudInferenceService:
    columns = [
        "TransactionAmt", "TransactionAmt_log", "TransactionHour", "has_identity",
        "has_device_info", "ProductCD_freq", "card4_freq", "card6_freq", "DeviceType_freq",
        "P_emaildomain_freq", "R_emaildomain_freq", "C1", "C13", "C14", "card1",
    ]
    columns += [f"x{i}" for i in range(FEATURE_COUNT - len(columns))]
    frame = pd.DataFrame(np.zeros((60, FEATURE_COUNT), dtype="float32"), columns=columns)
    frame.loc[30:, "TransactionAmt"] = 200
    model = LGBMClassifier(n_estimators=8, min_child_samples=2, n_jobs=1, random_state=42, verbosity=-1)
    model.fit(frame, [0] * 30 + [1] * 30)
    models = folder / "models"
    models.mkdir()
    joblib.dump(model, models / "lightgbm_model.joblib")
    (models / "lightgbm_metadata.json").write_text(json.dumps({
        "model_type": "LightGBM", "threshold": 0.5, "feature_columns": model.feature_name_,
        "best_iteration": model.best_iteration_,
    }), encoding="utf-8")

    holdout = folder / "encoded" / "holdout"
    holdout.mkdir(parents=True)
    (folder / "features").mkdir()
    rows = frame.iloc[[30, 0]].copy()
    rows.insert(0, "TransactionID", [10, 20])
    rows.insert(1, "TransactionDT", [1, 2])
    rows.to_parquet(holdout / "part-00000.parquet", index=False)
    rows[["TransactionID", "TransactionDT"]].to_parquet(folder / "features/holdout_ids.parquet", index=False)
    return FraudInferenceService(models)


def seed(db, service, folder):
    for path in sorted((ROOT / "sql/ddl").glob("*.sql")):
        db.execute(path.read_text(encoding="utf-8"))
    # Include a false alarm, a missed fraud and an unlabelled transaction.
    db.execute("""
        INSERT INTO dw.dim_relative_time (relative_day, relative_hour) VALUES (0, 0);
        INSERT INTO dw.dim_card_profile DEFAULT VALUES;
        INSERT INTO dw.dim_product (product_cd) VALUES ('W');
        INSERT INTO dw.dim_device (device_type) VALUES ('mobile');
        INSERT INTO dw.dim_email_domain DEFAULT VALUES;
        INSERT INTO dw.fact_transaction (
            transaction_id, transaction_dt, transaction_amt, dataset_split, is_fraud, has_identity,
            relative_time_key, product_key, card_profile_key, device_key, payer_email_key, recipient_email_key
        ) VALUES
            (10, 1, 200, 'train', 0, 1, 1, 1, 1, 1, 1, 1),
            (20, 2, 0, 'train', 1, 1, 1, 1, 1, 1, 1, 1),
            (30, 3, NULL, 'test', NULL, 0, 1, 1, 1, 1, 1, 1);
        INSERT INTO dw.etl_run_log (train_rows, test_rows) VALUES (2, 1);
    """)
    scores = score_holdout(service, folder)
    counts = persist(db, scores, service.model_version, service.threshold)
    if counts != {"scores_inserted": 2, "alerts_inserted": 1}:
        raise RuntimeError(f"Unexpected batch result: {counts}")


def check_stack(folder: Path):
    project = "fraudx-test-" + uuid4().hex[:12]
    service = prepare_fixture(folder)
    reports = folder / "reports"
    reports.mkdir()
    (reports / "ci-fixture.json").write_text(json.dumps({"run": project}), encoding="utf-8")
    empty_env = folder / "empty.env"
    empty_env.touch()
    base = "./" + folder.relative_to(ROOT).as_posix()
    password = secrets.token_hex(24)
    env = dict(os.environ, POSTGRES_PASSWORD=password, FRAUDX_EXTERNAL_VOLUME="false",
               FRAUDX_VOLUME_NAME=project + "-data", FRAUDX_POSTGRES_CONTAINER=project + "-pg",
               FRAUDX_MODEL_DIR=base + "/models", FRAUDX_HOLDOUT_DIR=base + "/encoded/holdout",
               FRAUDX_REPORTS_DIR=base + "/reports", FRAUDX_API_PORT="0", FRAUDX_WEB_PORT="0",
               FRAUDX_DB_PORT="0")
    command = ["docker", "compose", "-p", project, "--env-file", str(empty_env), "-f", "docker-compose.yml"]

    def compose(*args, capture=False):
        return subprocess.run([*command, *args], cwd=ROOT, env=env, check=True,
                              text=True, stdout=subprocess.PIPE if capture else None).stdout

    def port(name, internal):
        address = compose("port", name, str(internal), capture=True).strip()
        host, number = address.rsplit(":", 1)
        if host != "127.0.0.1":
            raise RuntimeError(f"Unexpected bind address: {address}")
        return int(number)

    try:
        compose("up", "--build", "--wait", "--wait-timeout", "120")
        with psycopg.connect(host="127.0.0.1", port=port("postgres", 5432), dbname="fraudx_dw",
                             user="fraudx", password=password, connect_timeout=5) as db:
            seed(db, service, folder)
        url = f"http://127.0.0.1:{port('frontend', 8080)}"
        subprocess.run(["node", "node_modules/@playwright/test/cli.js", "test"],
                       cwd=ROOT / "frontend", check=True,
                       env=dict(os.environ, FRAUDX_E2E_URL=url, FRAUDX_E2E_RUN=project))
    finally:
        compose("down", "--volumes", "--rmi", "local")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=ROOT, prefix=".fraudx-test-") as tmp:
        check_stack(Path(tmp))
