# FraudX dashboard

React, TypeScript and Vite interface for the FraudX API. It covers alert review, scoring, explanations and model results.

## Start it

For the built app, follow [Run the dashboard with Compose](../README.md#run-the-dashboard-with-compose) and open <http://127.0.0.1:8080>. The image excludes local reports. For a clean checkout without the dataset, use the [isolated browser tests](../README.md#12--testing-and-ci).

### Local development

You need Node.js (developed on 24), the FraudX API with a scored warehouse, and the Python environment from the [main README](../README.md).

From the repository root, in PowerShell:

```powershell
docker compose up -d --wait postgres api
.\.venv\Scripts\Activate.ps1
python frontend/scripts/export_data.py
```

Then, in `frontend/`:

```powershell
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>.

The dev server passes `/api` to `http://127.0.0.1:8001`, because the API sends no CORS headers. If your API runs elsewhere, copy `.env.example` to `.env.local` and change `FRAUDX_API_URL`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 5173 |
| `npm run build` | Type check, then build to `dist/` |
| `npm run preview` | Serve the build on port 4173, with the same proxy |
| `npm run lint`, `npm test`, `npm run typecheck` | Checks |

A real deployment needs a web server that serves `dist/`, returns `index.html` for unknown paths and passes `/api` to FastAPI without the `/api` prefix.

## Transactions and Alerts

Open **Transactions** to browse all warehouse IDs. Filter by score band, actual label or model decision. **Show missed fraud** selects labeled fraud with a negative prediction. The latest score determines each row. Select a row for details and follow the alert link to review that specific decision.

**Alerts** retains reviews across all model versions. Both screens request 20 rows at a time. The server searches, sorts and filters before pagination. The URL preserves the filters, page and open record.

## Fraud Analytics and Data Insights

Open **Fraud Analytics** at `/analytics` to switch between daily and hourly results, compare volume, amount and fraud rate, or inspect each chart as a table. All figures on this page use labeled rows. The risk breakdown follows the latest stored decision per transaction. Check group size when comparing rates, particularly for rare payer domains.

Open **Data Insights** at `/data-insights` for warehouse checks. The split selector changes the totals, identity coverage and missing-field analysis. Load history always compares both splits. The warehouse enforces unique transaction IDs. The separate source audit checks the original CSV files before loading.

After upgrading, rebuild the API with `docker compose up -d --build --wait postgres api`. Run `python frontend/scripts/export_data.py --reports-only` from the repository root to refresh the optional source audit from `reports/data_quality/primary_key_validation.csv` and `missing_value_summary.csv`. These files come from the data understanding notebook. Database queries still run when exports are unavailable.

## Where the numbers come from

There is no demonstration data. A result that cannot be loaded is shown as unavailable.

| Source | Used for |
| --- | --- |
| Live API | Service status, warehouse totals, transactions, alerts, status changes, notes, new predictions, fraud analytics and load checks |
| `public/data/`, written by the export script | Recorded metrics, curves, threshold policies, SHAP and gain importance, Overview daily totals and source audit |

`scripts/export_data.py` reads the local reports, model and validation and holdout data, and changes none of them. It rescores both sets to draw the curves, and stops if its holdout PR-AUC or ROC-AUC differs from the recorded report. It writes totals only, with no transaction rows or IDs. Add `--reports-only` to skip the model. The output is ignored by Git, so run the script again after retraining. It is copied into `dist/` at build time.

### Risk levels

| Level | Score out of 100 | Reason |
| --- | --- | --- |
| High | 72.7 and above | The model's decision threshold |
| Medium | 24.9 to 72.7 | Starts at the recorded "Recall >= 80%" policy |
| Low | Below 24.9 | |

Medium is a display category. The model threshold determines whether a transaction is flagged.

## Explain predictions and review errors

**Fraud Prediction** calls `POST /explain` once. The chart shows the five strongest local TreeSHAP contributions and can expand to ten. The baseline, displayed effects and remaining effects add up to the raw log-odds before rounding. A positive value pushes the prediction toward fraud.

In **Transactions** or **Alerts**, select **Explain this score** to check a stored decision. This requires the matching model and encoded holdout files. An unavailable explanation leaves review tools usable. The two recorded validation examples remain available under **Explainable AI**.

**Model Performance** compares validation metrics for the majority baseline, logistic regression and LightGBM. Baselines use a 0.5 threshold. LightGBM uses its validation-selected threshold. The separate live error panel groups the latest scored, labeled transactions by product. Click an error count to inspect the corresponding transactions.

After preparing the model-ready data, generate the comparison reports from the repository root. Use a full export on first setup to generate the evaluation curves.

```powershell
python -m src.models.train_baseline
python -m src.models.train_logistic
python frontend/scripts/export_data.py --reports-only
```

## Structure

```text
scripts/export_data.py   Local reports and model -> public/data
src/api/                 HTTP client, queries and response types
src/state/               Theme, motion and name preferences, risk levels
src/utils/               Formatting, risk and feature helpers, with tests
src/components/ui/       Button, card and form controls
src/components/layout/   Sidebar, top bar and page shell
src/components/charts/   Charts, each with a table view
src/components/          Gauge, counters, orb, table, drawer, panels
src/pages/               One file per page, loaded on demand
```

Design tokens (colors, radii, shadows, light and dark themes) are CSS variables in `src/index.css`. Change a color there and every component follows. The root `.gitignore` ignores folders named `lib`, so helpers live in `src/utils`.

Animation follows the device's reduced motion setting. Settings can override it. Theme, motion and display name are saved in the browser only.

## What the backend does not offer yet

| Missing | Effect in the dashboard |
| --- | --- |
| A setting for the threshold | Threshold analysis is a what-if view and changes nothing |
| Accounts and sign-in | Anyone who can open the dashboard can change alerts, so keep it on a trusted network |
