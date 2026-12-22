# ChurnGuard — AI Product Manager Case Study

> **Profit-Aware Retention Engine**
>
> Live product: https://churn-rescue-ai.web.app
>
> Repository: https://github.com/kovidanand/Churn-Rescue-AI

ChurnGuard is a Firebase-native retention decision workspace that helps subscription businesses stop churn without eroding margin through blanket discounts. It combines calibrated churn prediction, budget-aware offer routing, deterministic policy guardrails, and human approval in one responsive browser application.

## Problem & Product Thesis

Subscription teams commonly treat every at-risk customer as equally actionable. That creates two costly failure modes:

- **Blanket discounts** waste margin on customers who would have retained anyway.
- **Uncontrolled AI outreach** can invent discounts or refund promises.

ChurnGuard separates prediction from decision-making. The system estimates churn risk, calculates expected 6-month saved revenue, compares that value with offer cost, and routes only profitable customers into a retention action.

### North Star & Guardrail Metrics

| Metric | Definition |
| --- | --- |
| **North Star: Net Revenue Retained after Offer Cost** | Expected 6-month retained revenue minus intervention cost, summed across allocated customers |
| **Discount Spend % of MRR** | Offer cost divided by monthly recurring revenue in the target population |
| **Policy Compliance Rate** | Percentage of drafted outreach messages passing all deterministic guardrail checks |

## What the Product Delivers

- Interactive budget and churn-threshold simulator
- 4-segment profit-aware offer router
- Searchable, risk-tier-filterable customer retention queue
- Browser-generated outreach grounded in customer risk reasons
- Deterministic discount and refund policy checks
- Human approval/dismissal audit trail
- Client-side CSV import for custom subscriber datasets
- Firebase Authentication and Cloud Firestore persistence

## Architecture

```text
Offline Python ML Pipeline
  backend/ml/train.py
  -> Scikit-Learn Logistic Regression
  -> 0.8351 ROC-AUC on 7,032 Telco records
  -> JSON artifacts

Firebase Spark (Free Tier)
  Firebase Hosting
    -> React + TypeScript + Tailwind SPA
    -> static scored_customers.json + metrics.json
    -> browser CSV parser + custom dataset state

  Firebase Authentication
    -> email/password, Google, password reset

  Cloud Firestore
    -> campaign approval/dismissal audit trail
    -> localStorage fallback for restricted permissions

Client-side Decision Engine
  -> 4-segment offer routing
  -> expected saved revenue + net expected profit
  -> deterministic regex policy guardrails
  -> human approval before campaign logging
```

The live application has no external application backend. The Python pipeline remains in the repository for offline reproducibility and model development.

## 4-Segment Profit-Aware Offer Router

| Segment | Eligibility | Cost | Estimated save rate |
| --- | --- | --- | --- |
| Concierge Support | High risk, monthly bill >= $70, no tech support | $10 | 35% |
| Loyalty Discount 15% (3 mo) | High risk, month-to-month contract | 15% x 3 monthly charges | 45% |
| Onboarding Guide | 35%-threshold risk, tenure <= 12 months | $0 | 20% |
| No Offer / Protect Margin | Low risk or offer cost exceeds expected savings | $0 | 0% |

Eligible customers are sorted by net expected profit and allocated until the monthly budget is reached.

```text
expected_6m_saved_revenue =
  churn_probability × save_rate × (6 × monthly_charges)

net_expected_profit =
  expected_6m_saved_revenue − offer_cost
```

## CSV Import

Authenticated workspace users can import a custom subscriber dataset directly in the browser. The required columns are:

```text
customer_id
monthly_charges
tenure_months
contract
churn_probability
top_risk_reasons
```

The browser parser validates required headers, numeric ranges, integer tenure, duplicate IDs, and malformed rows. Valid imports immediately replace the active workspace dataset across ROI, routing, queue, and outreach. Users can reset to the bundled Telco dataset at any time.

## Guardrails & Human-in-the-Loop Safety

Before a campaign is approved:

- Unauthorized discount language is blocked for Concierge Support and Onboarding Guide.
- Loyalty Discount 15% cannot mention a percentage above 15%.
- Refund, reimbursement, money-back, and cash-back promises are blocked.
- A human analyst reviews the final email and explicitly approves or dismisses it.
- Approved/dismissed decisions are logged to Firestore, with localStorage fallback for restricted permissions.

## Firebase Spark Deployment

The live product uses:

- Firebase Hosting for the React SPA and static ML JSON
- Firebase Authentication for account access
- Cloud Firestore for campaign history
- Browser-only TypeScript for routing and guardrails

No Render service or external application backend is required.

## Local Development

```powershell
cd frontend
npm install
npm run dev
```

Build and deploy:

```powershell
cd frontend
npm run build

cd ..
firebase deploy --only hosting
```

## Offline ML Reproducibility

```powershell
.venv\Scripts\python.exe backend/ml/train.py
```

The offline pipeline compares a majority-class baseline, Logistic Regression with scaling and one-hot encoding, and Random Forest. The committed evaluation reports `0.8351` ROC-AUC for Logistic Regression.

## Screenshots

Add portfolio screenshots under `docs/screenshots/` using these paths:

```text
docs/screenshots/landing-page.png
docs/screenshots/roi-simulator.png
docs/screenshots/retention-queue.png
```

Recommended captures:

- Landing page: 1440×900, full above-the-fold bento hero
- ROI simulator: 1440×900, active budget and threshold controls
- Retention queue: 1440×900, search/filter bar and selected customer panel

## Responsible AI

ChurnGuard uses calibrated tabular ML for probability estimates, not opaque LLM scoring. AI-like outreach copy is deterministic and grounded only in customer risk reasons and the assigned offer. Human approval remains the final control point.
