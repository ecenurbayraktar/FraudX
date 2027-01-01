# FraudX

FraudX scores financial transactions with LightGBM and gives analysts a queue of alerts to review. The prediction API accepts **412 named features** for one transaction. A separate batch job scores the temporal holdout, saves the results in PostgreSQL and opens alerts for transactions that reach the decision threshold.

**Stage 12** · [Testing and CI](#12--testing-and-ci) · [Dashboard setup](frontend/README.md) · [Explain a decision](docs/API.md#explain-a-decision) · [Explore fraud and data quality](docs/API.md#fraud-analytics-and-data-quality) · [Browse transactions](docs/API.md#browse-transactions) · [Scoring results](#holdout-results) · [Review alerts](docs/API.md#review-stored-alerts) · [Run with Docker](#fraud-detection-api-with-docker-compose)

| Method | Endpoint | Result |
|---|---|---|
| GET | `/health` | Service status and model readiness |
| GET | `/model/info` | Classifier, feature count, best iteration and decision threshold |
| POST | `/predict` | One prediction from a validated JSON record |
| POST | `/explain` | Prediction and local TreeSHAP contributions for the same input |
| GET | `/transactions/{id}/explanation` | Reproduce and explain a stored decision |
| GET | `/transactions` | Search, filter and sort all warehouse transactions, including unscored rows |
| GET | `/transactions/{id}` | Actual label, latest model decision and matching alert |
| GET | `/alerts` | Filtered, paginated alerts in risk order |
| GET | `/alerts/{id}` | Alert details and analyst notes |
| PATCH | `/alerts/{id}` | Change status and append a note |
| GET | `/analytics/overview` | Warehouse totals, risk scores and alerts by status |
| GET | `/analytics/trends` | Labeled totals, relative days and hours |
| GET | `/analytics/segments` | Fraud by product, device, payer domain, amount and latest risk |
| GET | `/analytics/quality` | Missing fields, identity coverage and warehouse load history |
| GET | `/analytics/errors` | False positives and negatives across scored, labeled transactions by product |

To try the API after [preparing the model](#prepare-the-local-model) and [configuring Compose](#fraud-detection-api-with-docker-compose), run the following commands from the repository root.

```powershell
docker compose up -d --build --wait api
python examples/predict.py
```

The example uses synthetic data from the running server. You can also execute it in [Swagger UI](http://127.0.0.1:8001/docs). A fresh clone can run the [API tests](docs/API.md#run-the-api-tests) with synthetic fixtures before training a model.

## System architecture

```mermaid
flowchart LR
    A[IEEE-CIS CSVs] --> B[Data understanding and EDA]
    A --> C[ETL pipeline]
    C --> D[(Parquet)]
    D --> E[(PostgreSQL warehouse)]
    D --> F[Temporal split and feature engineering]
    F --> G[LightGBM training and evaluation]
    G --> X[SHAP analysis]
    G --> M[Model and metadata]
    M --> H[FastAPI inference]
    R[412 model-ready features] --> H
    H --> S[Risk score and review flag]
    F --> BATCH[Holdout batch scoring]
    M --> BATCH
    BATCH --> Q[Stored scores and alerts]
    Q --> E
    E --> APT[Transaction, alert and analytics API]
    APT --> I[React dashboard]
    H --> I
    classDef done fill:#d1fae5,stroke:#059669,color:#064e3b
    class A,B,C,D,E,F,G,X,M,H,R,S,BATCH,Q,APT,I done
```

Inference runs independently of PostgreSQL. The dashboard reads warehouse records through FastAPI and loads exported evaluation reports separately.

## Development roadmap

| Phase | Status | Deliverable |
|---|---|---|
| 01 — Project setup | Completed | Repository, Python environment, dependency file |
| 02 — Data understanding | Completed | `notebooks/01_data_understanding.ipynb` |
| 03 — Exploratory data analysis | Completed | `notebooks/02_eda.ipynb` |
| 04 — ETL pipeline | Completed | Modular Python pipeline and tests |
| 05 — Data warehouse | Completed | PostgreSQL star schema and SQL analytics |
| 06 — Feature engineering | Completed | Temporal splits, training-only encoding and model-ready data |
| 07 — Machine learning | Completed | Baselines, LightGBM and threshold selection |
| 08 — Evaluation and explainability | Completed | Temporal holdout evaluation, feature importance and SHAP |
| 09 — Fraud detection API | Completed | Inference, validation, integration tests and Docker Compose |
| 10 — Risk scoring and alert management | Completed | Versioned batch scores, review queue, analyst notes and summary metrics |
| 11 — Dashboard | Implemented | React interface for monitoring, scoring and model evaluation |
| 11.1 — Transaction management | Implemented | All transactions, missed fraud, score details and a separate alert queue |
| 11.2 — Fraud Analytics and Data Insights | Implemented | Labeled fraud trends, segment comparisons, source checks and load reconciliation |
| 11.3 — Advanced explainability | Implemented | Local TreeSHAP for predictions and stored scores, validation comparison and error review |
| 12 — Testing and CI | Implemented | PostgreSQL integration tests, Docker Compose, Playwright and automated dashboard builds |
| 13 — Deployment | Planned | Deployment and portfolio documentation |

## 01 — Project setup

Established a modular repository, Python 3.11 virtual environment, dependency tracking and local-only data directories. Jupyter notebooks support exploration; reusable Python modules support automation.

```mermaid
flowchart LR
    A[Git repository] --> B[Python virtual environment]
    B --> C[Dependencies]
    C --> D[Jupyter notebooks]
    C --> E[Python modules and tests]
    A --> F[Gitignore and data restrictions]
```

## 02 — Data understanding

The IEEE-CIS Fraud Detection dataset contains anonymized transaction and identity information. We inspected file dimensions, column types, missingness, primary keys, target distribution and join integrity. TransactionID is a join key, not a predictive feature. TransactionDT represents relative time, not a known calendar timestamp.

```mermaid
erDiagram
    TRAIN_TRANSACTION ||--o| TRAIN_IDENTITY : TransactionID
    TEST_TRANSACTION ||--o| TEST_IDENTITY : TransactionID
    TRAIN_TRANSACTION {
        int TransactionID PK
        int isFraud
        int TransactionDT
        float TransactionAmt
    }
    TRAIN_IDENTITY {
        int TransactionID PK
        string DeviceType
        string DeviceInfo
    }
    TEST_TRANSACTION {
        int TransactionID PK
        int TransactionDT
        float TransactionAmt
    }
    TEST_IDENTITY {
        int TransactionID PK
        string DeviceType
        string DeviceInfo
    }
```

Identity coverage is optional, so a left join preserves transactions without identity records. Class imbalance motivates precision-recall evaluation rather than accuracy alone.

## 03 — Exploratory data analysis

The EDA notebook examines transaction amounts, product categories, relative time, card and address features, email domains, device and identity attributes, missingness and numeric correlations.

```mermaid
flowchart TD
    A[Training transactions and identity] --> B[Validated left join]
    B --> C[Amount and product analysis]
    B --> D[Relative time analysis]
    B --> E[Card, address, email and device analysis]
    B --> F[Missingness and correlations]
    C --> G[Risk hypotheses]
    D --> G
    E --> G
    F --> G
    G --> H[Local charts and quality reports]
    G --> I[Feature engineering]
```

**Technical decisions:** compare fraud rates alongside transaction counts; flag low-support categories; preserve missingness as potentially informative; treat correlations as exploratory rather than causal. Target-derived category rates are not directly reused as model features. Generated EDA reports and notebook outputs remain local.

## 04 — ETL pipeline

**Status: completed and validated locally on the full dataset.** The ETL package separates extraction, transformation, validation and loading into reusable modules. Train and test are processed separately in configurable 50,000-row chunks, with identity data loaded per split.

```mermaid
flowchart TD
    A[Raw transaction and identity CSVs] --> B[Check transaction schemas]
    K[etl_config.json] --> B
    B --> C[Read identity and normalize headers]
    C --> D[Validate identity keys and schema]
    D --> E[Read transaction chunk]
    E --> F[Validate keys, target and cross-chunk uniqueness]
    F --> G[One-to-one left join and has_identity flag]
    G --> H[Normalize data types]
    H --> I[Write temporary Parquet part]
    I --> J{More chunks?}
    J -->|Yes| E
    J -->|No| L[Check row counts and identity coverage]
    L --> M{Both splits complete?}
    M -->|No| C
    M -->|Yes| N[Write manifest and publish staged dataset]
    N --> O[(Train and test Parquet)]
    N --> P[Local ETL summary]
    F -.-> Q[On validation error: log and stop]
    L -.-> Q
```

| Module | Responsibility |
|---|---|
| `extract.py` | CSV reading and identity header normalization |
| `transform.py` | Left join, identity flag and type normalization |
| `validate.py` | Key and target checks |
| `load.py` | Parquet part writing |
| `pipeline.py` | Orchestration, logging, split-level checks and staged publication |
| `configs/etl_config.json` | Paths, chunk size and expected counts |
| `tests/test_etl.py` | Unit tests |

```mermaid
sequenceDiagram
    participant U as CLI
    participant P as Pipeline
    participant E as Extract
    participant V as Validate
    participant T as Transform
    participant L as Load
    U->>P: Run with configuration
    loop Train and test
        P->>E: Read identity and chunks
        loop Each chunk
            P->>V: Check keys and target
            P->>T: Join and normalize
            P->>L: Write staged Parquet part
        end
        P->>V: Check split totals
    end
    P->>P: Publish staged dataset and report
    P-->>U: Summary or error
```

Missing values are preserved; numeric features retain float64 precision where applicable. The pipeline stages outputs before replacing the previous dataset. PostgreSQL loading is implemented in the following milestone.

### Validation results

The full training and test datasets were processed successfully. Parquet row counts matched the source transaction counts for both splits, identity coverage was preserved, and the training fraud count remained unchanged. All five ETL unit tests passed (join, duplicate detection, target validation, identity headers and normalization). Generated datasets and quality reports remain local and are excluded from Git. These checks do not constitute exhaustive integration or model validation.

## 05 — PostgreSQL data warehouse

The [SQL views](sql/analytics) summarize transaction volume, product risk and daily activity. The [dashboard queries](backend/app/analytics.py) also analyze relative hours, device type, payer domain, transaction amount, latest model risk, missing values, identity coverage and committed load history. They run against existing warehouse tables without a reload.

**Status: completed and validated locally.** PostgreSQL runs in Docker with persistent storage and a loopback-only port. DBeaver provides SQL exploration. The Python loader projects selected analytical columns from Parquet into staging using PostgreSQL COPY, then populates dimensions and transaction facts through SQL transformations. Full ML features remain in Parquet.

```mermaid
flowchart TD
    A[Parquet] --> B[Python COPY loader]
    B --> C[staging.transactions]
    C --> D[SQL dimension loading]
    C --> E[SQL fact loading]
    D --> E
    E --> F[analytics.fraud_kpis]
    E --> G[analytics.product_risk]
    E --> H[analytics.daily_transactions]
    B --> L[dw.etl_run_log]
    F --> I[DBeaver]
    G --> I
    H --> I
```

```mermaid
erDiagram
    DIM_RELATIVE_TIME ||--o{ FACT_TRANSACTION : time
    DIM_PRODUCT ||--o{ FACT_TRANSACTION : product
    DIM_CARD_PROFILE ||--o{ FACT_TRANSACTION : card
    DIM_DEVICE ||--o{ FACT_TRANSACTION : device
    DIM_EMAIL_DOMAIN ||--o{ FACT_TRANSACTION : payer
    DIM_EMAIL_DOMAIN ||--o{ FACT_TRANSACTION : recipient
```

| Schema | Responsibility |
|---|---|
| `staging` | Transaction ingestion |
| `dw` | Five dimensions, transaction fact and ETL run log |
| `analytics` | KPI, product risk and daily transaction views |

Each transaction has one fact row keyed by TransactionID. Time is relative. Test labels remain NULL. The loader replaces staging and transaction rows in one database transaction while reusing dimension keys. Score and alert history is retained across reloads. A deferred foreign key requires the loader to restore every scored transaction ID before commit.

### Validation results

The full local load was reported successful. SQL KPI row counts and training fraud counts matched the ETL results, product risk aggregates matched the EDA results, and all expected warehouse objects were listed. The local `.env` is ignored by Git. Exhaustive integration and reload testing remain future work.

## 06–08 — Features, training and explainability

The pipeline sorts transactions by relative time and transaction ID, then assigns the first 70% to training, the next 15% to validation and the last 15% to holdout. It derives missingness, amount and time features and fits category frequencies on training data only.

The LightGBM training script excludes the transaction identifier, raw timestamp and target from the classifier inputs. It selects a decision threshold by maximizing validation F1. The holdout evaluation reuses that threshold. Gain importance and SHAP reports describe global patterns and individual predictions.

### Prepare the local model

Use the [development environment and ETL outputs](#local-setup) below. Run these steps once on a fresh setup. Training replaces the local model and metadata.

```powershell
python -m src.features.split
python -m src.features.pipeline
python -m src.features.fit_encoding
python -m src.features.apply_encoding
python -m src.features.model_dataset
python -m src.features.validate_model_dataset
python -m src.models.train_lightgbm
python -m src.models.validate_artifact
```

## 09 — Fraud detection API

FastAPI loads the classifier and its metadata at startup. Pydantic checks field names, types and ranges before the service restores training order and runs inference. Send preprocessed values with explicit `null` entries for missing data. Raw transaction preprocessing remains a future extension.

See the [API guide](docs/API.md) for local and Docker startup, Python, PowerShell and curl examples, response fields and Turkish validation messages.

## 10 — Batch scoring and review alerts

### Holdout results

The local LightGBM run used a decision threshold of 0.727296, rounded here for display. The threshold was selected on validation data before scoring the holdout.

| Measure | Result |
|---|---:|
| Distinct transactions scored | 88,581 |
| Alerts generated | 2,711 (3.06%) |
| Alerts with a positive fraud label | 1,436 |
| False positives | 1,275 |
| Fraud cases missed | 1,647 |
| Precision | 52.97% |
| Recall | 46.58% |

The model flagged 1,436 of 3,083 labeled fraud cases. Analysts would review about 3 in every 100 transactions at this threshold. Repeating the same batch added zero scores and zero alerts.

### Run batch scoring

After [preparing the model](#prepare-the-local-model), run `python -m src.scoring.batch` from the repository root to preview holdout counts without a database connection. The batch reads IDs and features together from the encoded Parquet partitions. It checks every ID and timestamp against the temporal split and excludes identifiers, raw timestamps and labels from inference.

To persist results, first load the [warehouse](#warehouse-setup) and verify that `FRAUDX_DATABASE_URL` points to the intended `fraudx_dw` database. Then run the following command. If the warehouse listens on a different host port, append `--port PORT` with that port number.

```powershell
python -m src.scoring.batch --write
```

The batch checks transaction timestamps and amounts against the warehouse. Each transaction has one score per model version. The version depends on the trained file and the decision threshold. PostgreSQL stores the probability, the threshold and a 0–100 risk score. A probability at or above the threshold opens a review alert. No payment is blocked.

Repeating the batch preserves existing alerts, statuses and analyst notes. Conflicting scores for the same version cause a rollback. The review queue includes open and in-review alerts across versions.

```sql
SELECT alert_id, transaction_id, risk_score, status, model_version
FROM analytics.alert_queue
ORDER BY risk_score DESC, alert_id
LIMIT 20;
```

### Review alerts

With both services running and scores loaded, use the following read-only requests to check the dashboard totals and the five highest-risk open alerts.

```powershell
$base = "http://127.0.0.1:8001"
Invoke-RestMethod "$base/analytics/overview" | ConvertTo-Json
$page = Invoke-RestMethod "$base/alerts?status=open&limit=5"
$page.items | Format-Table alert_id, status, risk_score
```

Use `GET /alerts/{id}` to inspect a decision. Use `PATCH /alerts/{id}` to move an alert to `in_review` or `closed` and append analyst notes. Closed alerts remain accessible by ID. The [API guide](docs/API.md#review-stored-alerts) covers filtering, pagination and updates.

### Verify the workflow

```powershell
python -m pytest -q tests/test_scoring.py tests/test_alerts.py
```

The PostgreSQL tests use synthetic transactions and require `FRAUDX_TEST_DATABASE_URL` pointing to a separate empty database named `fraudx_test`. They skip when this variable is unset. Keep local credentials, transaction data, notes and trained artifacts out of Git. The API has no authentication and is intended for local use.

## Technology stack

| Layer | Technologies |
|---|---|
| Data engineering | Python, Pandas, NumPy, PyArrow, Parquet |
| Data warehouse | PostgreSQL 17, SQL, DBeaver, Psycopg, Docker |
| Machine learning | Scikit-learn, LightGBM, SHAP |
| Inference API | FastAPI, Pydantic, Uvicorn |
| Testing and packaging | Pytest, HTTPX2, Docker Compose |

## Local setup

```powershell
git clone https://github.com/ecenurbayraktar/FraudX.git
cd FraudX
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Accept the Kaggle competition rules, download the five CSV files and place them in `data/raw/`. Run the notebooks in order. To execute the ETL pipeline, run:

```powershell
python -m pip install pytest pyarrow
python -m pytest tests/test_etl.py -v
python -m src.etl.pipeline
```

Expected local outputs: `data/processed/etl/train/`, `data/processed/etl/test/`, `data/processed/etl/manifest.json` and `reports/data_quality/etl_summary.json`.

### Warehouse setup

Copy `.env.example` to `.env` and replace both `CHANGE_ME` placeholders with the same local password. Set `FRAUDX_DB_PORT` and the port in `FRAUDX_DATABASE_URL` to the same available host port. The default is 5433. The API container uses `postgres:5432` internally.

If adopting a pre-existing `fraudx_pgdata` volume, stop the standalone server first and set `FRAUDX_EXTERNAL_VOLUME=true`. Set `FRAUDX_POSTGRES_CONTAINER` to an unused name if the standalone container still exists. Never run two PostgreSQL servers on the same data volume.

For a new warehouse, start PostgreSQL and load the data after ETL.

```powershell
docker compose up -d --wait postgres
python -m pytest tests/test_warehouse.py -v
python -m src.warehouse.load
```

Connect DBeaver to the configured host port (default `127.0.0.1:5433`), database `fraudx_dw`, using your local credentials. See `docs/DATA_WAREHOUSE.md` for details.

### Fraud detection API with Docker Compose

Run these commands from the repository root. If you do not have a local `.env`, copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`. Compose requires that variable when parsing the warehouse configuration. Prediction works without a database connection. The Compose API uses the PostgreSQL service and its password for alert review and analytics.

[Train the model locally](#prepare-the-local-model) before starting the API. Compose mounts `artifacts/models/` read-only. It must contain a trusted matching pair of `lightgbm_model.joblib` and `lightgbm_metadata.json`. The image is built from `backend/` and excludes model files and datasets.

```powershell
docker compose up -d --build --wait api
docker compose ps api
Invoke-RestMethod http://127.0.0.1:8001/health
```

Open [Swagger UI](http://127.0.0.1:8001/docs) and execute the synthetic example under `POST /predict`. Set `FRAUDX_API_PORT` in `.env` to change the host port. The container listens on port 8000.

Use `docker compose logs --tail 50 api` for startup errors, `docker compose restart api` after replacing both model files and `docker compose stop api` to stop only the API. Use `docker compose up -d --build --wait postgres api` for both services. Once the warehouse has scores, follow the [alert review examples](docs/API.md#review-stored-alerts).

### Run the dashboard with Compose

After the model and warehouse are ready, start all three services from the repository root.

```powershell
docker compose up -d --build --wait postgres api frontend
docker compose ps
Invoke-RestMethod http://127.0.0.1:8080/api/health
```

Open [the dashboard](http://127.0.0.1:8080). Change `FRAUDX_WEB_PORT` in `.env` to use another host port. Nginx serves the built React app and proxies `/api/` to FastAPI on the Compose network. The [optional dashboard exports](frontend/README.md#where-the-numbers-come-from) are mounted read-only from `frontend/public/data/`. Refresh them without rebuilding the image. Keep the services on loopback because alert review has no authentication.

## 12 — Testing and CI

[GitHub Actions](.github/workflows/ci.yml) runs on pushes, pull requests and manual dispatch. The backend job tests against PostgreSQL 17. The frontend job runs ESLint, Vitest and the TypeScript/Vite build, then keeps the static dashboard for seven days. Once both jobs pass, Playwright exercises the built images through Nginx. The workflow does not deploy a public service.

For a clean checkout use Python 3.11 in a fresh virtual environment, Node.js 24 and Docker Compose v2 with `--wait` support. Run from the repository root. No Kaggle files, trained model or local `.env` are required.

```powershell
python -m pip install -r requirements-ci.txt
python -m pytest -q -rs
cd frontend
npm ci
npm run lint
npm test
npm run build
npx playwright install chromium
cd ..
python -m scripts.check_stack
```

Pytest reports skips for missing local model or SHAP artifacts. To enable its database tests, set `FRAUDX_TEST_DATABASE_URL` to an empty, disposable database named `fraudx_test` as in CI. Never use the application warehouse for these tests.

The [stack check](scripts/check_stack.py) creates its own Compose project with dynamic loopback ports, a temporary volume and synthetic LightGBM and Parquet fixtures. It applies the warehouse DDL and runs batch scoring. Browser tests cover transaction filters, stored and new explanations, alert updates, analytics, load reconciliation and mobile error review. The runner removes its test services and volume even if an assertion fails. To use an installed Chrome browser, set `FRAUDX_BROWSER_CHANNEL=chrome` instead of installing Chromium.

## Dataset and usage restrictions

FraudX uses the IEEE-CIS Fraud Detection dataset provided through Kaggle by IEEE-CIS and Vesta Corporation for educational, research and non-commercial portfolio purposes. The dataset is subject to the original competition rules. Raw data, processed transaction-level data and restricted artifacts are not distributed through this repository. Users must independently accept the competition rules and obtain the dataset directly from Kaggle.

- [Dataset](https://www.kaggle.com/competitions/ieee-fraud-detection/data)
- [Competition rules](https://www.kaggle.com/competitions/ieee-fraud-detection/rules)

Any source-code license does not grant rights to redistribute or commercially use the original dataset. Source-code sharing remains subject to applicable competition conditions.

## Disclaimer

FraudX is an educational and portfolio project. It is not connected to a real banking system and is not intended for production financial decision-making.
