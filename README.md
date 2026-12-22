# KeepLine — Profit-Aware Retention Engine

KeepLine is a 100% Firebase serverless retention decision platform. It combines calibrated machine learning, profit-aware offer routing, deterministic policy guardrails, Firebase Authentication, and Firestore campaign audit trails.

**Live application:** https://churn-rescue-ai.web.app  
**Source repository:** https://github.com/kovidanand/Churn-Rescue-AI

## Architecture

```text
Python ML Pipeline (offline / reproducible)
  -> Logistic Regression + Random Forest evaluation
  -> scored_customers.json + metrics.json

Firebase Hosting
  -> React + TypeScript + Tailwind
  -> static ML artifacts
  -> deterministic TypeScript retention engine

Firebase Authentication
  -> email/password, Google, password reset

Cloud Firestore
  -> campaign approvals / dismissals
  -> localStorage fallback when permissions are restricted
```

The Firebase project remains `churn-rescue-ai`. The Python backend is retained only for offline training and data science reproducibility; the live application has no external application backend.

## Product Workflow

1. The offline Python pipeline cleans the Telco dataset and trains three models.
2. Scored customers and evaluation metrics are copied into `frontend/public/data/`.
3. Firebase Hosting serves the static artifacts and React application.
4. The TypeScript engine assigns one of four offers and allocates budget by net expected profit.
5. Outreach is grounded in customer risk reasons and assigned offers.
6. Deterministic guardrails block unauthorized discounts and refund promises.
7. Authenticated analysts approve or dismiss campaigns, logged to Firestore or localStorage.

## Offer Router

| Segment | Eligibility | Cost | Estimated save rate |
| --- | --- | --- | --- |
| Concierge Support | High risk, monthly bill >= $70, no tech support | $10 | 35% |
| 15% Loyalty Cap | High risk, month-to-month contract | 15% x 3 months | 45% |
| $0 Onboarding | 35%-threshold risk, tenure <= 12 months | $0 | 20% |
| Protect Margin / No Offer | Low risk or cost exceeds expected savings | $0 | 0% |

## Repository Layout

```text
backend/ml/train.py             Offline reproducible ML training
backend/ml/artifacts/           Committed model/evaluation artifacts
frontend/public/data/           Static ML JSON artifacts
frontend/src/pages/             Landing and authentication views
frontend/src/components/        Brand and dashboard shell
frontend/src/context/           Firebase Authentication context
frontend/src/services/          Firebase, API, and retention engine
data/                           Telco training dataset
firebase.json                   Hosting + Firestore configuration
firestore.rules                 Campaign collection rules
.firebaserc                     Firebase project mapping
```

## Local Development

```powershell
cd frontend
npm install
npm run dev
```

The frontend uses static ML JSON and Firebase services; no application backend server is required.

## Production Build & Deployment

```powershell
cd frontend
npm run build

cd ..
firebase deploy --only hosting
```

Firebase Hosting publishes `frontend/dist` and rewrites SPA routes to `index.html`.

## Model Reproducibility

The offline pipeline compares a majority-class baseline, Logistic Regression with scaling/one-hot encoding, and Random Forest. The committed evaluation reports a `0.8351` ROC-AUC for Logistic Regression.

```powershell
.venv\Scripts\python.exe backend/ml/train.py
```

The live KeepLine frontend does not retrain or invoke Python.
