# ChurnRescue AI — Profit-Aware Retention Engine

ChurnRescue AI is a full-stack retention decision platform that combines predictive churn modeling, profit-aware offer routing, AI-assisted outreach, and human approval workflows. It helps retention teams direct limited intervention budgets toward customers where the expected value exceeds the cost.

**Live frontend:** https://churn-rescue-ai.web.app  
**Backend:** Render-ready via `render.yaml`

## Product Highlights

- Predictive churn scoring using a trained Telco customer churn model
- Four-segment offer router with budget-constrained allocation
- Expected 6-month revenue savings and net-profit calculations
- Gemini-powered outreach drafting with deterministic offline fallback
- Guardrails for unauthorized discounts and refund promises
- Human approval/dismissal workflow with campaign history
- Executive dashboard for budget, ROI, segment, model, and threshold analysis

## Architecture

```text
React + TypeScript + Tailwind
        |
        | REST / JSON
        v
FastAPI + Pydantic
        |
        +-- sklearn artifacts and profit-aware optimizer
        +-- Gemini outreach and policy guardrails
        +-- Firebase Admin / local JSON campaign persistence
```

The frontend is hosted on Firebase Hosting. The FastAPI service is configured for one-click deployment on Render. The backend reads committed, pre-trained artifacts, so a Render instance does not need to retrain the model on startup.

## Core Workflow

1. The backend loads the committed scored customer artifact.
2. The optimizer assigns each customer to one of four offer segments.
3. Eligible customers are sorted by net expected profit and allocated until the monthly budget is reached.
4. A retention manager reviews the customer, drafts outreach, and checks policy guardrails.
5. Approved or dismissed campaigns are persisted to Firestore when configured, or to a local JSON fallback.

## Offer Segmentation

| Segment | Eligibility | Cost | Estimated save rate |
| --- | --- | --- | --- |
| Concierge Support | High risk, monthly bill >= $70, no tech support | $10 | 35% |
| Loyalty Discount 15% (3 mo) | High risk, month-to-month contract | 15% x 3 months | 45% |
| Onboarding Guide | 35%-threshold risk, tenure <= 12 months | $0 | 20% |
| No Offer / Protect Margin | Low risk or cost exceeds expected savings | $0 | 0% |

## Repository Layout

```text
backend/
  main.py                  FastAPI application and endpoints
  services/
    optimizer.py           Offer routing and budget simulation
    ai_outreach.py         Gemini drafting + guardrails
    firebase_db.py         Firestore/local persistence
  ml/
    train.py               Reproducible model training pipeline
    artifacts/             Committed model and evaluation artifacts
  tests/test_api.py        Endpoint and guardrail tests

frontend/
  src/
    App.tsx                Three-tab dashboard
    services/api.ts        Typed backend client
    services/firebase.ts   Optional Firebase Web SDK setup

data/
  WA_Fn-UseC_-Telco-Customer-Churn.csv

render.yaml                Render backend blueprint
firebase.json              Firebase Hosting configuration
.firebaserc                Firebase project mapping
```

## Local Development

### Backend

```powershell
.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Run backend tests:

```powershell
.venv\Scripts\python.exe -m pytest -v backend/tests/test_api.py
```

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

The frontend defaults to `http://127.0.0.1:8000`. Set `VITE_API_BASE_URL` in `frontend/.env` to override it.

## Environment Variables

### Backend

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Enables Gemini outreach drafting; omitted values use the deterministic fallback |
| `GOOGLE_APPLICATION_CREDENTIALS` | Optional Firebase Admin credential path |

For Firebase Admin, a repository-root `service_account.json` is also detected when present. If neither configuration exists, campaign records persist to `backend/data/approved_campaigns.json`.

### Frontend

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | FastAPI base URL |
| `VITE_FIREBASE_*` | Optional Firebase Web SDK configuration |

Never commit `.env`, `frontend/.env`, or service-account credentials.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Backend health check |
| GET | `/api/roi-simulation` | Budget simulation and enriched customer offers |
| GET | `/api/metrics` | Model comparison and evaluation metrics |
| POST | `/api/outreach/draft` | Draft outreach and return guardrail results |
| POST | `/api/campaigns/approve` | Persist approved or dismissed campaign decisions |
| GET | `/api/campaigns/history` | Retrieve campaign history |

## Production Deployment

### Render API

1. Create a new Blueprint from this repository.
2. Render reads `render.yaml`.
3. Set `GEMINI_API_KEY` in the Render dashboard when Gemini drafting is desired.
4. Deploy the `churn-rescue-api` service.

### Firebase Hosting

1. Build the frontend with `npm run build`.
2. Set `VITE_API_BASE_URL` to the deployed Render API URL before building.
3. Run `firebase deploy --only hosting`.

The committed `firebase.json` publishes `frontend/dist` and rewrites all routes to `index.html`.

## Model & Evaluation

The training pipeline compares:

- Majority-class baseline
- Logistic Regression with scaling and one-hot encoding
- Random Forest Classifier

Evaluation includes accuracy, precision, recall, F1-score, ROC-AUC, threshold-vs-profit, and top feature importances. The trained model and evaluation artifacts are committed under `backend/ml/artifacts/`.

## Responsible AI

- AI-generated outreach is grounded only in committed customer risk reasons.
- The policy guardrail layer blocks unauthorized discount language and refund promises.
- Human approval remains required before a campaign is logged.
- The application has a deterministic offline fallback when Gemini is unavailable.
