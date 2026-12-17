# Data Warehouse

The analytical warehouse projects selected columns from the full Parquet dataset. Full features remain in Parquet for ML. TransactionID is the fact grain; relative time is not a calendar timestamp. Null dimension attributes are retained. Train/test labels remain separate. COPY, SQL transforms and validation run in one transaction. Reload replaces staging and facts and reuses dimension keys. Risk score and alert facts are deferred until scoring is implemented.

```mermaid
erDiagram
 DIM_RELATIVE_TIME ||--o{ FACT_TRANSACTION : time
 DIM_PRODUCT ||--o{ FACT_TRANSACTION : product
 DIM_CARD_PROFILE ||--o{ FACT_TRANSACTION : card
 DIM_DEVICE ||--o{ FACT_TRANSACTION : device
 DIM_EMAIL_DOMAIN ||--o{ FACT_TRANSACTION : payer
 DIM_EMAIL_DOMAIN ||--o{ FACT_TRANSACTION : recipient
```

Run `python -m src.warehouse.load` after configuring `.env`. Existing manually created container can be used as-is; Compose is for reproducibility, not to start a second container with the same name. Never publish the local database or data. Full database integration must be verified locally.
