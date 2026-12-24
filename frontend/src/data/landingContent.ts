export const VERIFIED_MODEL_AUC = '0.8480'
export const VERIFIED_DATASET_ROWS = '7,043'

export type IndustryId = 'saas' | 'fintech' | 'telecom'

export interface IndustryPlaybook {
  id: IndustryId
  label: string
  priorGuidance: string
  aliases: string[]
  signals: string[]
  actions: string[]
  transferNote: string
}

export const INDUSTRY_PLAYBOOKS: IndustryPlaybook[] = [
  {
    id: 'saas',
    label: 'B2B SaaS',
    priorGuidance: 'Typical churn prior: 3%–8% via prior-odds adjustment',
    aliases: ['account_id', 'mrr_usd', 'billing_cycle', 'days_since_last_login'],
    signals: [
      'Seat usage or active login drop-off',
      'Rising support ticket volume prior to renewal',
      'Annual vs. monthly contract transition window',
      'Champion inactivity or missing onboarding milestones',
    ],
    actions: [
      'Guided onboarding sequence before risk escalates',
      'Proactive customer success outreach for high-MRR accounts',
      'Annual billing switch incentives within policy caps',
    ],
    transferNote:
      'Start immediately with base transfer scoring and set Expected Org Churn % in Policy Settings to match your true monthly churn. Switch to the in-browser custom trainer once you have 200+ labeled historical accounts.',
  },
  {
    id: 'fintech',
    label: 'Fintech & Billing',
    priorGuidance: 'Typical churn prior: 4%–12% via prior-odds adjustment',
    aliases: ['user_id', 'subscription_fee', 'months_active', 'failed_payments'],
    signals: [
      'Repeated card declines or expired payment methods',
      'Dip in monthly transaction volume or active balances',
      'Early KYC or verification drop-off friction',
      'Manual invoice settlement vs. automatic debit',
    ],
    actions: [
      'Route failed-payment accounts to Involuntary / Dunning Recovery',
      'Separate card-retry outreach from loyalty discounts',
      'Protect margin by avoiding discounts on billing-only failures',
    ],
    transferNote:
      'Map your failed_payments or past-due column to billing_issue in the Universal Schema Mapper so ChurnGuard isolates involuntary churn from voluntary cancellation risk.',
  },
  {
    id: 'telecom',
    label: 'Telecom & Consumer',
    priorGuidance: `Benchmark baseline: Telco dataset (${VERIFIED_DATASET_ROWS} rows, ${VERIFIED_MODEL_AUC} CV ROC-AUC)`,
    aliases: ['customerID', 'MonthlyCharges', 'tenure', 'Contract'],
    signals: [
      'Month-to-month early tenure cliff (0–12 months)',
      'Manual electronic check vs. automatic payment',
      'High monthly bill without active tech support add-on',
      'Low add-on service bundle depth',
    ],
    actions: [
      'Concierge support outreach for high-ARPU accounts without tech support',
      'Capped loyalty discount for eligible month-to-month accounts',
      '$0 onboarding guide for lower-risk early-tenure cohorts',
    ],
    transferNote:
      'Exact schema match delivers 100% weighted feature coverage using the calibrated 5-fold CV Logistic Regression model running directly inside the browser.',
  },
]

export const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Connect',
    detail:
      'Upload raw CSV/JSON, sync a read-only Supabase, Google Sheets, or HTTPS REST endpoint, or use the SQL/Python bridge.',
  },
  {
    step: '02',
    title: 'Audit & Map',
    detail:
      'Auto-map columns, flag potential leakage (cancel_reason, churn dates), and inspect duplicates, missing values, and outliers.',
  },
  {
    step: '03',
    title: 'Score & Route',
    detail:
      'Run Logistic Regression in a browser Web Worker (base or custom-trained), apply prior shift, and route offers by expected net profit.',
  },
  {
    step: '04',
    title: 'Approve & Measure',
    detail:
      'Review policy-checked emails, log outcomes against a Holdout Control group, and export a printable Executive Brief.',
  },
] as const

export const COMPARISON_ROWS = [
  {
    metric: 'Primary Goal',
    blanket: 'Reduce headline churn',
    churnOnly: 'Predict who leaves',
    churnGuard: 'Maximize Net Revenue Retained',
  },
  {
    metric: 'Discount Waste',
    blanket: 'High — pays sure-things',
    churnOnly: 'Medium — risk score only',
    churnGuard: 'Controlled via margin-aware offer cap',
  },
  {
    metric: 'Cross-Industry Base Rate',
    blanket: 'Not applicable',
    churnOnly: 'Static score scale',
    churnGuard: 'Prior-odds shift + custom training',
  },
  {
    metric: 'Leakage & Data Audit',
    blanket: 'None',
    churnOnly: 'Manual spreadsheet checks',
    churnGuard: 'Automated pre-score checks',
  },
  {
    metric: 'Database Credentials',
    blanket: 'N/A',
    churnOnly: 'Often requires server secrets',
    churnGuard: 'No DB passwords stored; read-only bridge',
  },
  {
    metric: 'Outreach Guardrails',
    blanket: 'Manual review',
    churnOnly: 'None',
    churnGuard: 'Regex policy checks + human sign-off',
  },
  {
    metric: 'Measuring Real Lift',
    blanket: 'Assumed',
    churnOnly: 'Correlated only',
    churnGuard: 'Holdout Control + z-test',
  },
] as const

export const SECURITY_CARDS = [
  {
    title: 'Browser-Local Scoring (Web Worker)',
    detail:
      'Uploaded CSV/JSON files are audited, scored, and optionally trained inside a dedicated browser Web Worker. Raw customer rows stay in session memory.',
  },
  {
    title: 'Volatile In-Memory API Keys',
    detail:
      'Optional read-only Bearer or API key headers for live HTTPS endpoints exist strictly in memory and are never saved to Firestore or localStorage.',
  },
  {
    title: 'Read-Only SQL Bridge',
    detail:
      'ChurnGuard never requests PostgreSQL, MySQL, Snowflake, or BigQuery passwords. Copy the read-only SQL/Python snippet and run it in your environment.',
  },
  {
    title: 'Per-UID Firestore Isolation',
    detail:
      'Security rules enforce request.auth.uid == uid across settings, metadata, and campaign logs, and restrict campaign updates strictly to outcome fields.',
  },
  {
    title: 'Human-in-the-Loop Outreach',
    detail:
      'Drafted retention messages are checked against active discount caps, refund blocks, and custom banned phrases—nothing is ever auto-sent.',
  },
  {
    title: 'Formula-Safe CSV Exports',
    detail:
      'All CSV downloads pass through safeCsvCell neutralization, prefixing =, +, -, @, tab, and CR cells while preserving clean numeric values.',
  },
] as const

export const FAQ_ITEMS = [
  {
    question:
      'Can I connect PostgreSQL, MySQL, Snowflake, or BigQuery directly?',
    answer:
      'Browsers cannot safely open raw database TCP connections without exposing credentials. Instead, ChurnGuard provides a read-only SQL query and Python extraction bridge you run in your secure environment, then upload or sync via a read-only HTTPS endpoint.',
  },
  {
    question:
      'Will a telecom-trained model over-predict churn for my SaaS or fintech company?',
    answer:
      'If left unadjusted, yes—Telco has a ~26.5% churn base rate. ChurnGuard lets you set your Expected Org Churn % in Policy Settings to apply an exact prior-odds intercept shift, and includes an in-browser custom trainer for datasets with historical churn labels.',
  },
  {
    question: 'What happens to my uploaded CSV files and HTTPS API keys?',
    answer:
      'Uploaded files are parsed, audited, and scored locally inside your browser session and are never uploaded to third-party servers. Optional HTTPS API keys stay strictly in volatile browser memory and are never written to Firestore or localStorage.',
  },
  {
    question: 'Does ChurnGuard send emails to customers automatically?',
    answer:
      'No. Every retention draft is validated against your active Policy Settings (discount cap, refund blocking, banned phrases) and requires explicit human review before you copy or approve and log it.',
  },
  {
    question: 'Do I need historical churn labels to get started?',
    answer:
      'No. You can score immediately with the calibrated Logistic Regression base model using mapped billing/tenure columns. Adding historical labels unlocks automated leakage checks, custom training, and honest baseline comparisons.',
  },
  {
    question:
      'How do I know whether retention offers actually caused customers to stay?',
    answer:
      'Set a deterministic Holdout Group % (10% or 20%) so a reproducible slice of eligible accounts receives no offer. As you mark outcomes as Retained or Churned, ChurnGuard runs a two-proportion z-test with a 95% confidence interval and 80%-power sample size guidance.',
  },
] as const
