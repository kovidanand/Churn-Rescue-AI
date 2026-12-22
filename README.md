# ChurnRescue AI — 100% Firebase Serverless

ChurnRescue AI is a production-style retention decision platform that runs entirely on the Firebase Spark (free) plan. It combines calibrated machine learning, profit-aware offer routing, deterministic policy guardrails, Firebase Authentication, and Firestore campaign audit trails.

**Live application:** https://churn-rescue-ai.web.app  
**Source repository:** https://github.com/kovidanand/Churn-Rescue-AI

## Architecture

```text
Python ML Pipeline (offline / reproducible)
  -> Logistic Regression + Random Forest evaluation
  -> committed scored_customers.json + metrics.json

Firebase Hosting
  -> React + TypeScript SPA
  -> static ML JSON artifacts
  -> deterministic TypeScript retention engine

Firebase Authentication
  -> email/password, Google, password reset, guest demo

Cloud Firestore
  -> campaign approvals / dismissals
  -> localStorage fallback when Firestore permissions are restricted
```

There is no Render service and no external application backend. The Python backend remains in the repository only for offline model training and data science reproducibility.

## Product Workflow

1. The offline Python pipeline cleans the Telco dataset and trains three models.
2. `backend/ml/artifacts/scored_customers.json` and `metrics.json` are copied into `frontend/public/data/`.
3. Firebase Hosting serves the static JSON and React application.
4. The TypeScript retention engine assigns one of four offers and allocates a monthly budget by net expected profit.
5. A deterministic email template is grounded in the customer’s risk reasons and assigned offer.
6. Guardrails block unauthorized discount language and refund promises.
7. Authenticated analysts or guest demo users approve/dismiss campaigns, which are logged to Firestore or localStorage.

## Profit-Aware Offer Router

| Segment | Eligibility | Cost | Estimated save rate |
| --- | --- | --- | --- |
| Concierge Support | High risk, monthly bill >= $70, no tech support | $10 | 35% |
| Loyalty Discount 15% (3 mo) | High risk, month-to-month contract | 15% x 3 months | 45% |
| Onboarding Guide | 35%-threshold risk, tenure <= 12 months | $0 | 20% |
| No Offer / Protect Margin | Low risk or cost exceeds expected savings | $0 | 0% |

The engine calculates:

```text
expected_6m_saved_revenue =
  churn_probability * save_rate * (6 * MonthlyCharges)

net_expected_profit =
  expected_6m_saved_revenue - offer_cost
```

Eligible customers are sorted by net expected profit and allocated until the monthly budget is reached.

## Repository Layout

```text
backend/
  ml/train.py                    Offline reproducible ML training
  ml/artifacts/                 Committed model/evaluation artifacts

frontend/
  public/data/
    scored_customers.json        Static scored customer artifact
    metrics.json                 Static model metrics artifact
  src/
    context/AuthContext.tsx      Firebase Authentication state
    pages/LandingPage.tsx        Executive SaaS landing page
    pages/AuthPage.tsx           Sign-in / sign-up
    components/DashboardShell.tsx
    services/firebase.ts         Firebase app, Auth, Analytics, Firestore
    services/retentionEngine.ts  Deterministic TypeScript business engine
    services/api.ts              Static data + Firestore/localStorage API

data/
  WA_Fn-UseC_-Telco-Customer-Churn.csv

firebase.json                    Firebase Hosting SPA routing
.firebaserc                      Firebase project mapping
```

## Local Development

```powershell
cd frontend
npm install
npm run dev
```

The frontend reads static data from `frontend/public/data/` and Firebase configuration from `frontend/.env.local`. No backend server is required.

## Firebase Configuration

The app uses Firebase Web SDK configuration from `frontend/.env.local` for development and `frontend/.env.production` for Hosting builds.

Required variables:

```env
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_MEASUREMENT_ID
```

Firestore writes are attempted first. If project rules restrict access, campaign approvals and dismissals fall back to browser `localStorage`, keeping Guest Demo mode fully usable.

## Model Reproducibility

The offline pipeline compares:

- Majority-class baseline
- Logistic Regression with StandardScaler and OneHotEncoder
- Random Forest Classifier

The committed evaluation output reports a `0.8351` ROC-AUC for Logistic Regression. Run the offline pipeline with:

```powershell
.venv\Scripts\python.exe backend/ml/train.py
```

The live frontend does not retrain or invoke Python.

## Production Build & Deployment

```powershell
cd frontend
npm run build

cd ..
firebase deploy --only hosting
```

Firebase Hosting publishes `frontend/dist`, with SPA rewrites to `index.html`.

## Responsible AI

- Email copy is grounded only in the customer’s committed `top_risk_reasons`.
- Offer language is limited to the assigned offer.
- Guardrails block unauthorized discounts and refund promises.
- Human approval remains required before campaign audit logging.
- Guest Demo mode is isolated from authenticated account state.
