CREATE INDEX IF NOT EXISTS fact_split_time_idx ON dw.fact_transaction(dataset_split, transaction_dt);
CREATE INDEX IF NOT EXISTS fact_product_idx ON dw.fact_transaction(product_key);
