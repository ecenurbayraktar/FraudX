# FraudX

### Intelligent Fraud Detection & Transaction Monitoring System

FraudX is an end-to-end financial transaction analytics and fraud detection platform combining Data Engineering, Data Warehousing, Machine Learning, and interactive Business Intelligence.

## Project Objectives

- Build scalable and reproducible ETL pipelines.
- Design a PostgreSQL data warehouse using a star schema.
- Analyze financial transactions using advanced SQL.
- Develop machine learning models for fraud detection.
- Generate explainable transaction risk scores.
- Build an interactive fraud monitoring dashboard.

## Dataset

IEEE-CIS Fraud Detection — Kaggle

The dataset contains anonymized transaction and identity information for financial fraud detection.

Raw datasets are excluded from this repository.

## Technology Stack

| Layer | Technologies |
|---|---|
| Data Engineering | Python, Pandas, NumPy, PyArrow |
| Data Warehouse | PostgreSQL, SQL, DBeaver |
| Machine Learning | Scikit-learn, XGBoost, LightGBM |
| Explainable AI | SHAP |
| Backend | FastAPI |
| Frontend | React, TypeScript, Recharts |
| Deployment | Docker, GitHub Actions |

## Planned Architecture

Raw Data → ETL Pipeline → Data Warehouse → Machine Learning → Risk Scoring → REST API → Interactive Dashboard

## Development Roadmap

- [x] Repository initialization
- [x] Development environment setup
- [x] Dataset acquisition
- [ ] Exploratory data analysis
- [ ] ETL pipeline development
- [ ] Data warehouse implementation
- [ ] Feature engineering
- [ ] Machine learning and model evaluation
- [ ] Backend API development
- [ ] Interactive dashboard
- [ ] Testing and deployment

## Project Status

Under active development.

## Disclaimer

FraudX is an educational and portfolio project. It is not connected to any real banking system and is not intended for production financial decision-making.

## Dataset and Usage Restrictions

FraudX uses the IEEE-CIS Fraud Detection dataset provided through Kaggle by IEEE-CIS and Vesta Corporation.

This project is developed for educational, research, and non-commercial portfolio purposes.

The dataset is subject to the original Kaggle competition rules. Raw data, processed transaction-level data, and restricted data artifacts are not distributed through this repository.

Users must independently accept the competition rules and obtain the dataset directly from Kaggle.

- Dataset: https://www.kaggle.com/competitions/ieee-fraud-detection/data
- Competition Rules: https://www.kaggle.com/competitions/ieee-fraud-detection/rules

Any license applied to the FraudX source code does not grant rights to redistribute or commercially use the original competition dataset.