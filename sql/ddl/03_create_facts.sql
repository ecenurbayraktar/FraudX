CREATE TABLE IF NOT EXISTS dw.fact_transaction (
 transaction_id bigint PRIMARY KEY, dataset_split text NOT NULL CHECK (dataset_split IN ('train','test')),
 transaction_dt bigint NOT NULL, transaction_amt double precision, is_fraud smallint, has_identity smallint NOT NULL CHECK (has_identity IN (0,1)), addr1 double precision, addr2 double precision,
 relative_time_key bigint NOT NULL REFERENCES dw.dim_relative_time, product_key bigint NOT NULL REFERENCES dw.dim_product, card_profile_key bigint NOT NULL REFERENCES dw.dim_card_profile, device_key bigint NOT NULL REFERENCES dw.dim_device, payer_email_key bigint NOT NULL REFERENCES dw.dim_email_domain, recipient_email_key bigint NOT NULL REFERENCES dw.dim_email_domain,
 CHECK ((dataset_split='train' AND is_fraud IS NOT NULL AND is_fraud IN (0,1)) OR (dataset_split='test' AND is_fraud IS NULL)));
CREATE TABLE IF NOT EXISTS dw.etl_run_log (run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, loaded_at timestamptz DEFAULT now(), train_rows bigint NOT NULL, test_rows bigint NOT NULL);
