# FraudX

FraudX turns IEEE-CIS transaction data into a PostgreSQL warehouse and a LightGBM fraud detection API. The API scores one preprocessed transaction at a time using **412 named features**. It returns a probability, a risk score and a review flag.

**Stage 09 complete** · [API reference](docs/API.md) · [Run with Docker](#fraud-detection-api-with-docker-compose) · [Python example](examples/predict.py)

| Method | Endpoint | Result |
|---|---|---|
| GET | `/health` | Service status and model readiness |
| GET | `/model/info` | Classifier, feature count, best iteration and decision threshold |
| POST | `/predict` | One prediction from a validated JSON record |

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
    S -.-> Q[Stored scores and alerts]
    Q -.-> E
    E -.-> I[React dashboard]
    classDef done fill:#d1fae5,stroke:#059669,color:#064e3b
    classDef planned fill:#f1f5f9,stroke:#64748b,color:#334155
    class A,B,C,D,E,F,G,X,M,H,R,S done
    class Q,I planned
```

Solid arrows show the implemented workflow. Dashed arrows show planned integrations. Inference runs independently of PostgreSQL.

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
| Risk monitoring | Planned | Stored scores and alerts |
| Dashboard | Planned | React transaction monitoring interface |
| Deployment | Planned | Continuous integration and deployment |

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

The fact grain is TransactionID. Relative time is not a calendar timestamp. Test labels remain NULL. Reloads replace staging and facts while reusing dimension keys; the loader uses a database transaction. Risk score and alert facts are deferred until scoring is implemented.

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

Copy `.env.example` to `.env` and configure local credentials. For a fresh warehouse, run `docker compose up -d postgres`. Reuse an existing standalone `fraudx-postgres` container if you have one. Then run:

```powershell
python -m pytest tests/test_warehouse.py -v
python -m src.warehouse.load
```

Connect DBeaver to `127.0.0.1:5433`, database `fraudx_dw`, using your local credentials. See `docs/DATA_WAREHOUSE.md` for details.

### Fraud detection API with Docker Compose

Run these commands from the repository root. If you do not have a local `.env`, copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`. Compose requires that variable when parsing the warehouse configuration. The API runs independently and receives no database credentials.

[Train the model locally](#prepare-the-local-model) before starting the API. Compose mounts `artifacts/models/` read-only. It must contain a trusted matching pair of `lightgbm_model.joblib` and `lightgbm_metadata.json`. The image is built from `backend/` and excludes model files and datasets.

```powershell
docker compose up -d --build --wait api
docker compose ps api
Invoke-RestMethod http://127.0.0.1:8001/health
```

Open [Swagger UI](http://127.0.0.1:8001/docs) and execute the synthetic example under `POST /predict`. Set `FRAUDX_API_PORT` in `.env` to change the host port. The container listens on port 8000.

Use `docker compose logs --tail 50 api` for startup errors, `docker compose restart api` after replacing both model files and `docker compose stop api` to stop only the API. Use `docker compose up -d --build --wait` for both services on a fresh installation with port 5433 available and no existing standalone `fraudx-postgres` container.

## Dataset and usage restrictions

FraudX uses the IEEE-CIS Fraud Detection dataset provided through Kaggle by IEEE-CIS and Vesta Corporation for educational, research and non-commercial portfolio purposes. The dataset is subject to the original competition rules. Raw data, processed transaction-level data and restricted artifacts are not distributed through this repository. Users must independently accept the competition rules and obtain the dataset directly from Kaggle.

- [Dataset](https://www.kaggle.com/competitions/ieee-fraud-detection/data)
- [Competition rules](https://www.kaggle.com/competitions/ieee-fraud-detection/rules)

Any source-code license does not grant rights to redistribute or commercially use the original dataset. Source-code sharing remains subject to applicable competition conditions.

## Disclaimer

FraudX is an educational and portfolio project. It is not connected to a real banking system and is not intended for production financial decision-making.
