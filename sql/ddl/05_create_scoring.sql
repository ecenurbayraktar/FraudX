-- Keep scores across transaction reloads. The loader must restore referenced IDs by commit.
CREATE TABLE IF NOT EXISTS dw.fact_risk_score (
    transaction_id bigint NOT NULL REFERENCES dw.fact_transaction(transaction_id)
        DEFERRABLE INITIALLY DEFERRED,
    model_version text NOT NULL CHECK (model_version <> ''),
    fraud_probability double precision NOT NULL CHECK (fraud_probability BETWEEN 0 AND 1),
    threshold double precision NOT NULL CHECK (threshold BETWEEN 0 AND 1),
    risk_score double precision GENERATED ALWAYS AS (100 * fraud_probability) STORED,
    is_flagged boolean GENERATED ALWAYS AS (fraud_probability >= threshold) STORED,
    scored_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (transaction_id, model_version)
);

CREATE TABLE IF NOT EXISTS dw.fact_alert (
    alert_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transaction_id bigint NOT NULL,
    model_version text NOT NULL,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'closed')),
    reason text NOT NULL,
    analyst_note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (transaction_id, model_version),
    FOREIGN KEY (transaction_id, model_version)
        REFERENCES dw.fact_risk_score(transaction_id, model_version)
);

CREATE INDEX IF NOT EXISTS risk_score_latest
    ON dw.fact_risk_score (transaction_id, scored_at DESC, model_version DESC);

CREATE INDEX IF NOT EXISTS risk_score_by_model
    ON dw.fact_risk_score (model_version, risk_score DESC);

CREATE OR REPLACE VIEW analytics.alert_queue AS
SELECT a.alert_id, a.transaction_id, a.model_version, a.status, a.reason,
       a.created_at, t.transaction_amt, t.transaction_dt,
       s.fraud_probability, s.threshold, s.risk_score
FROM dw.fact_alert a
JOIN dw.fact_risk_score s USING (transaction_id, model_version)
JOIN dw.fact_transaction t USING (transaction_id)
WHERE a.status IN ('open', 'in_review');
