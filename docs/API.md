# FraudX API

Score one transaction with the locally trained LightGBM classifier. The caller supplies **412 named, preprocessed features**. The prediction endpoint returns a score without writing to PostgreSQL. The [alert endpoints](#review-stored-alerts) read and update the results of the separate batch scoring job.

| Runtime | Base URL | Interactive documentation |
|---|---|---|
| Docker Compose | `http://127.0.0.1:8001` | [Swagger UI](http://127.0.0.1:8001/docs) |
| Local Uvicorn | `http://127.0.0.1:8000` | [Swagger UI](http://127.0.0.1:8000/docs) |

These are the default ports. The service has no authentication. Keep it on loopback for local development and use synthetic requests for demonstrations.

## Start the service

Run commands from the repository root. A fresh clone contains the training code. [Prepare the local model](../README.md#prepare-the-local-model) before starting either runtime. Use only trusted, locally generated Joblib files.

- **Docker** — Follow the [Compose setup](../README.md#fraud-detection-api-with-docker-compose). The container reads `artifacts/models/` through a read-only mount.
- **Python 3.11** — In an activated virtual environment, run the following commands.

```powershell
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

The server checks the classifier, threshold, feature order and best iteration at startup. A missing or incompatible model prevents startup. Restart the service after replacing the model and metadata together.

## Try a prediction

In Swagger UI, expand **POST /predict**, select **Try it out**, then **Execute**. The example sets `TransactionAmt` to 100 and the remaining fields to zero. It exercises the interface and has no real transaction behind it.

### Python

[examples/predict.py](../examples/predict.py) reads the complete example from the server's OpenAPI document. It uses the Python standard library and works without local access to the model files.

```powershell
python examples/predict.py
python examples/predict.py --base-url http://127.0.0.1:8000
python examples/predict.py --print-request
```

### PowerShell

```powershell
$base = "http://127.0.0.1:8001"
Invoke-RestMethod "$base/health" | ConvertTo-Json
Invoke-RestMethod "$base/model/info" | ConvertTo-Json
$spec = Invoke-RestMethod "$base/openapi.json"
$example = $spec.paths.'/predict'.post.requestBody.content.'application/json'.example
$body = $example | ConvertTo-Json -Depth 5 -Compress
Invoke-RestMethod "$base/predict" -Method Post -ContentType "application/json" -Body $body | ConvertTo-Json
```

### curl in Bash

```bash
base=http://127.0.0.1:8001
curl -fsS "$base/health"
curl -fsS "$base/model/info"
python examples/predict.py --base-url "$base" --print-request | \
  curl -fsS "$base/predict" -H 'Content-Type: application/json' --data-binary @-
```

## Endpoint reference

### GET /health

A ready process returns HTTP 200 with the model loaded.

```json
{"status": "ok", "model_loaded": true}
```

### GET /model/info

The active model determines the values. This example shows the locally tested classifier.

```json
{
  "model_type": "LightGBM",
  "feature_count": 412,
  "best_iteration": 1214,
  "threshold": 0.7272964020656679
}
```

### POST /predict

Send `Content-Type: application/json` and a JSON object with a single key, `features`. Its value is an object keyed by feature name. Retrieve the full list from `components.schemas.PredictionRequest.properties.features.required` in [OpenAPI](http://127.0.0.1:8001/openapi.json).

| Input | Accepted values |
|---|---|
| Feature names | Exactly the model's keys in any order. Omit `TransactionID`, `TransactionDT` and `isFraud`. |
| Feature values | Finite JSON numbers within float32 range, or `null` for unknown values. Supply at least one number. |
| `TransactionAmt`, `TransactionAmt_log` | Nonnegative numbers |
| `TransactionHour` | Integer from 0 through 23 |
| `has_identity`, `has_device_info` | 0 or 1 |
| `missing_count` | Nonnegative integer |
| `missing_ratio`, fields ending in `_freq` | Numbers between 0 and 1 inclusive |

The service preserves missing values and reorders features before prediction. The caller computes the derived fields and applies the training frequency mappings. The API does not check whether derived values agree with one another.

**HTTP 200** for the synthetic example with the model shown above

```json
{
  "fraud_probability": 0.04207772768999394,
  "risk_score": 4.207772768999394,
  "threshold": 0.7272964020656679,
  "is_fraud": false
}
```

`fraud_probability` is the classifier's positive-class output. `risk_score` equals 100 times that value. The API sets `is_fraud` to true when the **unrounded probability** meets or exceeds `threshold`. The flag suggests review. It does not block a payment.

## Explain a decision

`POST /explain` accepts the same JSON as `POST /predict`. It returns the original four prediction fields plus `model_version`, `base_value`, `raw_score`, `contributions` and `other_contributions`. The original prediction endpoint remains unchanged.

LightGBM computes TreeSHAP on the ordered float32 record. The API returns up to ten nonzero effects ordered by absolute magnitude. Each entry contains a feature name and a signed `shap_value` in log-odds. The baseline, displayed effects and signed remainder sum to the raw margin. Applying the sigmoid recovers the fraud probability. The server verifies this before returning an explanation. These effects describe model behavior and do not establish causality.

`GET /transactions/{id}/explanation` looks up the latest stored decision. Supply `?model_version=...` for an exact historical decision, as the alert drawer does. The server reads the ID and model inputs from the same encoded holdout partition. It checks version, threshold, amount, relative timestamp, probability and flag. Only the active model can explain a matching decision. No raw feature values are returned.

| Status | Meaning |
|---|---|
| 404 | No matching score or encoded record |
| 409 | Ambiguous ID, incompatible version, schema or decision mismatch |
| 503 | Warehouse or encoded data could not be read |

Compose mounts `data/processed/encoded/holdout` read-only. Rebuild the API after upgrading. Scoring new inputs works independently of the warehouse and encoded files.

```powershell
$base = "http://127.0.0.1:8001"
$schema = Invoke-RestMethod "$base/openapi.json"
$body = $schema.paths.'/explain'.post.requestBody.content.'application/json'.example | ConvertTo-Json -Depth 5
$result = Invoke-RestMethod "$base/explain" -Method Post -ContentType application/json -Body $body
$result.contributions | Format-Table
```

## Browse transactions

`GET /transactions` returns `items`, filtered `total`, `limit` and `offset`. Each warehouse transaction appears once. The most recent `scored_at` wins, with descending model version as the tie-breaker. Filters apply to that decision. Rows without a score have null prediction, score and model version. Test rows have a null actual label.

| Query parameter | Meaning |
|---|---|
| `transaction_id`, `q` | Exact positive ID or a substring of 1–19 digits |
| `risk` | `low`, `medium`, `high`, `scored` or `unscored` |
| `label` | `fraud`, `legitimate` or `unknown` based on the source label |
| `prediction` | `flagged` or `not_flagged`. Both exclude unscored rows. |
| `sort_by`, `order` | `transaction_id` (default), `transaction_dt`, `transaction_amt` or `risk_score`. Use `asc` or `desc` (default). Nulls come last, ties use ascending ID. |
| `limit`, `offset` | 1–100 results, default 25. Offset starts at 0. |

High follows each stored decision threshold. Of the remaining scored rows, medium starts at probability 0.24928012302846916, the validation policy for 80% recall in this release. Lower probabilities are low risk. Review this display boundary in `backend/app/transactions.py` when the policy changes.

`GET /transactions/{id}` returns the latest decision, product, device type, identity match, source split and the alert ID and status for that same version, if present. An unknown ID returns 404. Use the alert endpoints to inspect historical reviews or change a status.

```powershell
$base = "http://127.0.0.1:8001"
$missed = Invoke-RestMethod "$base/transactions?label=fraud&prediction=not_flagged&sort_by=risk_score"
if ($missed.total) { Invoke-RestMethod "$base/transactions/$($missed.items[0].transaction_id)" }
```

## Review stored alerts

Start PostgreSQL and the API with `docker compose up -d --build --wait postgres api` on a [configured installation](../README.md#warehouse-setup). Populate the warehouse and run [batch scoring](../README.md#10--batch-scoring-and-review-alerts) before reviewing alerts. Local Uvicorn reads `FRAUDX_DATABASE_URL` from the environment or the repository's `.env`. Compose uses the internal PostgreSQL service. If the warehouse is unavailable, database routes return HTTP 503. The health check reports model readiness only.

### GET /alerts

Returns `items`, the filtered `total` before pagination, `limit` and `offset`. All statuses are included by default. Results are ordered by descending risk, then ascending alert ID. Combine filters to narrow the result.

| Query parameter | Meaning |
|---|---|
| `status` | `open`, `in_review` or `closed` |
| `transaction_id` | Positive transaction ID |
| `model_version` | Exact model version |
| `min_risk_score`, `max_risk_score` | Inclusive bounds from 0 to 100 |
| `below_risk_score` | Exclusive upper bound from 0 to 100 |
| `q`, `sort_by`, `order` | Same choices as transactions. Default order is risk descending, then ascending alert ID. |
| `limit`, `offset` | 1–100 items per page, default 25. Offset starts at 0. |

```powershell
$base = "http://127.0.0.1:8001"
$page = Invoke-RestMethod "$base/alerts?status=open&min_risk_score=90&limit=5&offset=0"
$page.total
$page.items | Format-Table alert_id, transaction_id, status, risk_score
```

### GET /alerts/{id}

Use the alert ID from the list. The detail includes the transaction amount, relative transaction time, decision threshold, model probability, scoring time and accumulated analyst notes. Notes are omitted from list responses. An unknown ID returns 404.

```powershell
if ($page.items.Count -gt 0) {
    $alertId = $page.items[0].alert_id
    Invoke-RestMethod "$base/alerts/$alertId" | ConvertTo-Json
}
```

### PATCH /alerts/{id}

This operation writes to PostgreSQL. Choose a demo alert before trying it in Swagger. Send a status, a note, or both as JSON.

```json
{
  "status": "in_review",
  "analyst_note": "Review started. Check the transaction amount."
}
```

The response contains the updated detail. Omitted fields retain their existing values. Each new note is trimmed, must contain 1–2,000 characters and is appended on a new line. Sending the same note twice appends it twice. Empty updates, null values and unknown fields return 422. A closed alert remains available by ID and in the list with `status=closed`.

## Fraud analytics and data quality

All three endpoints are read-only. The first two include only transactions with a known source label. Each group contains `transactions`, `fraud_count`, `fraud_rate` (a fraction from 0 to 1), `total_amount` and `fraud_amount`. Sums ignore missing amounts and return null when no amount is available. A fraud amount measures transaction volume, not realized loss.

| Route | Fields and interpretation |
|---|---|
| `GET /analytics/trends` | `total`, `daily` and `hourly`. Relative day uses whole 86,400-second intervals. Hours 0–23 combine observations across days. Only observed periods appear. An empty population returns empty arrays and a null rate. |
| `GET /analytics/segments` | `product`, `device`, `payer_domain`, `amount` and `risk` each cover the labeled population once. Missing dimensions appear as Unknown. Amount bins start at 25, 50, 100, 250, 500, 1,000 and 2,500, inclusive. Risk follows the latest decision from the transaction explorer and includes unscored rows. |
| `GET /analytics/quality` | `splits` covers both train and test with labeled, matched, duplicate and missing counts. `loads` contains up to five committed loads, newest first. `matches_last_load` compares current counts for each split with the last committed load and is null without history. Failed attempts leave no committed row. |

### GET /analytics/errors

The live error report includes only labeled transactions with a stored score, using the same latest-version rule as Transactions. The `total` and `products` entries provide TP, TN, FP, FN, false positive rate (FP divided by FP + TN) and false negative rate (FN divided by FN + TP). Rates with an empty denominator are null. Model Performance links each error category to the matching transaction filters. The live population may differ from an exported evaluation.

```powershell
$base = "http://127.0.0.1:8001"
(Invoke-RestMethod "$base/analytics/trends").total
(Invoke-RestMethod "$base/analytics/segments").product | Format-Table
(Invoke-RestMethod "$base/analytics/quality").splits | Format-Table
```

### GET /analytics/overview

```powershell
Invoke-RestMethod "$base/analytics/overview" | ConvertTo-Json
```

The optional `model_version` filter applies to scores and alerts. `total_transactions` always counts the entire warehouse. `scored_transactions` counts distinct transaction IDs, while `total_scores` counts each model version separately. `average_risk_score` averages those scores. `total_alerts` includes `open_alerts`, `in_review_alerts` and `closed_alerts`.

`alert_rate` is the fraction of scores that generated an alert, including alerts later closed. It is independent of the ground-truth fraud label. When there are no matching scores, both the average and the rate are null.

## Diagnose a failed request

Run `python examples/predict.py --invalid` to send a complete request with `TransactionHour` set to 25. The example exits with code 1 and prints the HTTP 422 response to standard error.

```json
{
  "detail": [
    {
      "loc": ["body", "features", "TransactionHour"],
      "type": "less_than_equal",
      "msg": "Saat 0 ile 23 arasında bir tam sayı olmalı."
    }
  ]
}
```

Use `loc` for the field path, `type` for programmatic handling and `msg` for the Turkish correction message. The response lists up to ten errors and adds a count when there are more. It omits submitted values.

| Symptom | What to check |
|---|---|
| HTTP 405 | Use GET for reads, POST for prediction and PATCH for alert updates. |
| HTTP 422 | Fix malformed JSON, missing or unexpected keys, invalid types or out-of-range values. Send `null` instead of removing an unknown feature. |
| HTTP 500 | Check the server logs for an inference error. |
| Connection refused | Verify the port and startup logs. For Compose, use `docker compose ps api` and `docker compose logs --tail 50 api`. |

## Run the API tests

Install the root `requirements.txt` in a development environment. The test client runs in process and does not require a running server.

```powershell
python -m pytest -q tests/test_inference.py tests/test_input_validation.py tests/test_api.py tests/test_alerts.py
```

Synthetic fixtures exercise validation, startup, HTTP errors and classification at the threshold. Two additional comparisons run when the local trained model and validation Parquet data are available.

The PostgreSQL integration tests require `FRAUDX_TEST_DATABASE_URL` pointing to a separate, empty `fraudx_test` database. They create synthetic tables and exercise review changes and summaries without using the regular warehouse.
