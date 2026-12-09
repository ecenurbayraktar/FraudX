# FraudX

### Intelligent Fraud Detection & Transaction Monitoring System

FraudX is an educational, end-to-end financial transaction analytics and fraud detection project combining data engineering, data warehousing, machine learning and business intelligence.

**Current milestone:** ETL pipeline completed and validated locally; PostgreSQL data warehouse is the next milestone.

## System architecture

```mermaid
flowchart LR
    A[IEEE-CIS CSVs] --> B[Data understanding and EDA]
    A --> C[ETL pipeline]
    C --> D[(Parquet)]
    D -.-> E[(PostgreSQL warehouse)]
    D -.-> F[Feature engineering and ML]
    F -.-> G[Risk scoring and alerts]
    G -.-> E
    E -.-> H[FastAPI]
    H -.-> I[React dashboard]
    classDef done fill:#d1fae5,stroke:#059669,color:#064e3b
    classDef current fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef planned fill:#f1f5f9,stroke:#64748b,color:#334155
    class A,B done
    class C,D done
    class E,F,G,H,I planned
```

Green: completed milestone. Gray and dashed arrows: planned components.

## Development roadmap

| Phase | Status | Deliverable |
|---|---|---|
| 01 — Project setup | Completed | Repository, Python environment, dependency file |
| 02 — Data understanding | Completed | `notebooks/01_data_understanding.ipynb` |
| 03 — Exploratory data analysis | Completed | `notebooks/02_eda.ipynb` |
| 04 — ETL pipeline | Completed | Modular Python pipeline and tests |
| 05 — Data warehouse | Planned | PostgreSQL star schema and SQL analytics |
| 06 — Feature engineering | Planned | Leakage-aware feature pipeline |
| 07 — Machine learning | Planned | Baselines and tree-based classifiers |
| 08 — Evaluation and explainability | Planned | Temporal holdout, metrics, SHAP |
| 09 — Risk scoring | Planned | Versioned scores and alerts |
| 10 — Backend | Planned | FastAPI REST endpoints |
| 11 — Dashboard | Planned | React transaction monitoring interface |
| 12 — Testing and deployment | Planned | Integration tests, Docker and CI |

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
    G --> I[Future feature engineering]
```

**Technical decisions:** compare fraud rates alongside transaction counts; flag low-support categories; preserve missingness as potentially informative; treat correlations as exploratory rather than causal. Target-derived category rates are not directly reused as model features. Generated reports and notebook outputs remain local.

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

Missing values are preserved; numeric features retain float64 precision where applicable. The pipeline stages outputs before replacing the previous dataset. PostgreSQL loading is deliberately deferred to the next milestone.

### Validation results

The full training and test datasets were processed successfully. Parquet row counts matched the source transaction counts for both splits, identity coverage was preserved, and the training fraud count remained unchanged. All five ETL unit tests passed (join, duplicate detection, target validation, identity headers and normalization). Generated datasets and quality reports remain local and are excluded from Git. These checks do not constitute exhaustive integration or model validation.

## 05–12 — Planned development

The next milestone is a PostgreSQL warehouse with transaction facts and dimensions. Feature engineering will use temporal splits and training-only fitted transformations. Model evaluation will prioritize average precision, recall, precision and threshold trade-offs. Versioned risk scores and alerts will feed a FastAPI service and React dashboard. Public demos will use synthetic data. Detailed ER, model and API diagrams will be added as these components are implemented.

## Technology stack

| Layer | Technologies |
|---|---|
| Data engineering | Python, Pandas, NumPy, PyArrow, Parquet |
| Data warehouse (planned) | PostgreSQL, SQL, DBeaver |
| ML (planned) | Scikit-learn, XGBoost, LightGBM, SHAP |
| Application (planned) | FastAPI, React, TypeScript, Recharts |
| Testing and deployment | Pytest; Docker and GitHub Actions planned |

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

## Dataset and usage restrictions

FraudX uses the IEEE-CIS Fraud Detection dataset provided through Kaggle by IEEE-CIS and Vesta Corporation for educational, research and non-commercial portfolio purposes. The dataset is subject to the original competition rules. Raw data, processed transaction-level data and restricted artifacts are not distributed through this repository. Users must independently accept the competition rules and obtain the dataset directly from Kaggle.

- [Dataset](https://www.kaggle.com/competitions/ieee-fraud-detection/data)
- [Competition rules](https://www.kaggle.com/competitions/ieee-fraud-detection/rules)

Any source-code license does not grant rights to redistribute or commercially use the original dataset. Source-code sharing remains subject to applicable competition conditions.

## Disclaimer

FraudX is an educational and portfolio project. It is not connected to a real banking system and is not intended for production financial decision-making.
