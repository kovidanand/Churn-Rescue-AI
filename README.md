# ChurnGuard — Profit-Aware Retention Engine

> **Live app:** https://churn-rescue-ai.web.app  
> **Repository:** https://github.com/kovidanand/Churn-Rescue-AI

ChurnGuard is a serverless, Firebase-native retention decision workspace built for subscription businesses across **B2B SaaS**, **Fintech & Billing**, and **Telecom & Consumer**. Instead of wasting margin on blanket discounts, it pairs calibrated in-browser machine learning with pre-score data auditing, editable retention policies, deterministic guardrails, holdout lift testing, and human approval.

## Problem & North Star Metric

Subscription teams routinely fall into two failure modes:

- **Blanket discounting** pays margin away to customers who would have retained anyway.
- **Uncontrolled AI outreach** invents unauthorized discounts or refund promises.

ChurnGuard separates churn estimation from intervention routing. Every customer is evaluated on expected 6-month saved value (adjusted for gross margin) minus offer cost, and only profitable interventions are routed inside the monthly budget.

| Metric | Role | Definition |
| --- | --- | --- |
| **Net Revenue Retained after Offer Cost** | North Star | Expected 6-month retained value (scaled by gross margin %) minus intervention cost across allocated accounts |
| **Discount Spend Cap & Budget Adherence** | Guardrail | Per-user `maxDiscountPct`, duration, concierge cost, and monthly retention budget |
| **Policy Compliance Rate** | Guardrail | Share of drafted emails passing regex checks (discount caps, refund promise block, custom banned phrases) |
| **Observed Holdout Lift** | Validation | Two-proportion z-test comparing `Offered` vs. deterministic `Holdout Control` outcomes |

## Verified Model & Evaluation Facts

Source: [`frontend/public/data/metrics.json`](frontend/public/data/metrics.json) (5-fold stratified CV, `random_state=42`, `TotalCharges` blanks preserved as `0.0`):

- **Dataset:** Telco Customer Churn (`7,043` cleaned rows, `11` rows with `tenure == 0` kept, `26.54%` positive rate)
- **Promoted Live Model:** `Upgraded Logistic Regression (C=0.1)` with 5 engineered signals (`avg_charge_ratio`, `services_count`, `tenure_bucket`, `is_auto_pay`, `is_new_monthly`)
- **Platt Recalibration:** Evaluated via nested out-of-fold logits (`applied: false`; raw Brier `0.13423` vs. Platt Brier `0.134304`)

| Model | 5-Fold CV ROC-AUC | PR-AUC | Brier Score ↓ | Log Loss ↓ | Top-Decile Lift | F1 @ 0.50 |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline Logistic Regression | `0.8451 ± 0.0134` | `0.6567` | `0.1356` | `0.4175` | `2.88×` | `0.601` |
| **Upgraded Logistic Regression (`C=0.1`, Live)** | **`0.8480 ± 0.0113`** | **`0.6632`** | **`0.1342`** | **`0.4129`** | **`2.85×`** | **`0.590`** |
| `HistGradientBoostingClassifier` Benchmark | `0.8428 ± 0.0096` | `0.6527` | `0.1366` | `0.4196` | `2.88×` | `0.576` |

- **Python-to-TypeScript Inference Parity:** Verified via `npm --prefix frontend run check:parity` across **26 real Telco rows (including `tenure=0`)** against exact `model.predict_proba(...)` fixtures (`frontend/scripts/parity_fixtures.json`). Max error on last run: **`0.00000047`** (tolerance `< 1e-4`).

## Multi-Industry Capabilities (Verified in `frontend/src/`)

- **Pre-Score Data Quality & Leakage Audit (`frontend/src/services/dataAudit.ts`):** Detects duplicate IDs, missing % per column, constant columns, invalid/negative revenue, extreme outliers (`> 5× IQR` / `p99.5`), class imbalance, and zero-tenure share. Flags post-outcome leakage column names (`churn_date`, `cancel_reason`, etc.), exact target copies, and numeric features with univariate ROC-AUC `> 0.96`. Checks for behavioral/usage/support signals and provides 1-click **Deduplicate IDs**, **Impute Missing (Median)**, and **Exclude Leakage Columns** buttons.
- **Universal Schema Mapper & Base-Rate Prior Adjustment (`inferenceEngine.ts`, `policySettings.ts`):** Maps any CSV/JSON, published Google Sheets CSV, Supabase REST, or HTTPS endpoint. Supports optional `expectedChurnRatePct` (`0.5%–60%`) prior-odds intercept shift (`logit' = logit + ln((π_org/(1-π_org)) / (π_train/(1-π_train)))`), per-prediction `confidence_tier` (`High`, `Medium`, `Low — Sparse/OOD`), and optional `billing_issue` mapping routing failed-payment accounts to **`Involuntary / Dunning Recovery`** instead of loyalty discounts.
- **In-Browser Dynamic Trainer in Web Worker (`mlWorker.ts`, `browserTrainer.ts`):** Trains custom L2 Logistic Regression models off the main thread with live progress and a `Cancel` button (with main-thread fallback). Supports up to 20 extra safe non-leakage columns, optional engineered ratios (`revenue_per_tenure_month`, `is_early_tenure_3m`), optional time-ordered holdout splits by date column, and a 3-way baseline comparison (**Dummy Base-Rate Baseline**, **Simple Tenure Rule Baseline**, **Custom ChurnGuard Model**) reporting `ROC-AUC`, `PR-AUC`, `Brier`, `Log Loss`, `ECE`, `Top-Decile Lift`, and `F1`.
- **Profit-Aware Offer Router & Editable Policy (`PolicySettingsDrawer.tsx`, `retentionEngine.ts`):** Configures `workspaceName`, `expectedChurnRatePct`, `maxDiscountPct`, `discountDurationMonths`, `conciergeCost`, `grossMarginPct`, assumed save rates, refund blocking, and custom banned phrases—persisted per user in Firestore.
- **Per-Customer Risk Breakdown & What-If Simulator (`RiskWhatIfPanel.tsx`):** Pure CSS diverging bar chart of top 3 risk-increasing (crimson) and top 2 protective (emerald) logit drivers plus live toggles (`Switch to Annual Contract`, `Enable Automatic Payment`, `Add Tech Support`, `Test 10% Lower Bill`).
- **Closed-Loop Holdout Testing & Executive Brief (`insightsEngine.ts`, `ExecutiveBriefModal.tsx`):** Deterministic FNV-1a `Holdout Group %` (`0%`, `10%`, `20%`), inline `Pending` / `Retained` / `Churned` outcome chips, two-proportion z-test with 95% CI and 80%-power sample-size calculator, Tenure Hazard curve, PSI score-drift banner, Auto-Generated Insight Strip, and 1-click printable **Executive Brief** (`@media print`).

## Architecture & Security

| Layer | Implementation | Security & Privacy Guarantee |
| --- | --- | --- |
| **Hosting** | Firebase Hosting (`frontend/dist`) | Free Spark Plan SPA; zero external app server required for live inference |
| **Authentication** | Firebase Auth (Email/Password, Google, Reset) | Strict auth gating on `/app` (no guest/demo auth bypass); intended-route redirect on sign-in |
| **Database** | Cloud Firestore (`firestore.rules`) | Strict `request.auth.uid == uid` isolation under `users/{uid}/campaigns`, `users/{uid}/settings/policy`, and `users/{uid}/sources`; campaign `update` locked strictly to `outcome` and `outcome_updated_at` |
| **Scoring & Training** | Browser Web Worker (`mlWorker.ts`) | Uploaded CSV/JSON rows are processed locally in session memory; raw customer tables are not stored in Firestore or `localStorage` |
| **Live Connections** | Optional HTTPS REST / Read-Only SQL Bridge | Optional Bearer/API key headers stay strictly in volatile memory; no DB passwords are requested or stored |
| **Exports** | `frontend/src/services/safeCsv.ts` | RFC-4180 quoting + formula-injection neutralization (prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`) |

## Local Verification Commands

```powershell
# TypeScript-to-Python inference parity (26 rows incl. tenure=0)
npm --prefix frontend run check:parity

# Editable policy guardrails & deterministic holdout tests
npm --prefix frontend run check:policy

# Prior shift, leakage detector, safeCsvCell, z-test & dynamic trainer tests
npm --prefix frontend run check:advanced

# Static analysis & production build
npm --prefix frontend run lint
npm --prefix frontend run build

# Offline ML training & weight export
.venv\Scripts\python.exe backend/ml/train.py
.venv\Scripts\python.exe backend/ml/export_weights.py

# Backend API tests
.venv\Scripts\python.exe -m pytest -v backend/tests/test_api.py
```

### Deploy to Firebase

```powershell
firebase deploy --only hosting
# Or include Firestore security rules when changed:
firebase deploy --only firestore:rules,hosting
```

## Screenshots

Store portfolio captures under `docs/screenshots/` using these paths (capture manually at `1440×900` once signed in):

- `docs/screenshots/landing-hero.png` — Swiss-Editorial Bento hero with live Margin Leak Calculator and `02–04` strip
- `docs/screenshots/executive-roi.png` — Executive ROI tab with KPI cards, Observed vs. Projected strip, Auto-Generated Insights, and Simulation Controls
- `docs/screenshots/retention-queue.png` — Retention Queue with confidence/dunning badges, Risk Driver Breakdown, What-If toggles, and guarded outreach draft
- `docs/screenshots/model-evaluation.png` — 5-fold CV benchmark table, Reliability Curve, Cumulative Gains, Profit Peak Curve, Confusion Matrix, and Tenure Hazard Chart
- `docs/screenshots/data-audit.png` — Connect Data workspace showing Universal Schema Mapper, Leakage Alert, and 1-click cleaning controls
