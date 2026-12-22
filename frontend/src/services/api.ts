export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'

export interface Customer {
  customerID: string
  tenure: number
  MonthlyCharges: number
  Contract: string
  InternetService: string
  TechSupport: string
  PaymentMethod: string
  churn_probability: number
  top_risk_reasons: string[]
  offer_name: string
  offer_cost: number
  save_rate: number
  expected_6m_saved_revenue: number
  net_expected_profit: number
  eligible: boolean
  allocated: boolean
}

export interface RoiResponse {
  summary: {
    at_risk_mrr: number
    recommended_spend: number
    projected_net_savings: number
    roi_multiplier: number
    customers_targeted: number
  }
  segment_breakdown: Array<{
    offer_name: string
    customers: number
    allocated: number
    spend: number
    projected_net_savings: number
  }>
  customers: Customer[]
}

export interface GuardrailCheck {
  rule: string
  passed: boolean
  detail: string
}

export interface OutreachResponse {
  customer_id: string
  offer_name: string
  email_body: string
  guardrails: {
    passed: boolean
    checks: GuardrailCheck[]
  }
  customer: Customer
}

export interface CampaignRecord {
  customer_id: string
  decision: 'approved' | 'dismissed'
  offer_name: string
  email_body: string
  timestamp: string
  analyst_email?: string
}

export interface MetricsResponse {
  best_model: string
  models: Record<string, {
    accuracy: number
    precision: number
    recall: number
    f1_score: number
    roc_auc: number
  }>
  top_feature_importances: Array<{ feature: string; importance: number }>
  threshold_vs_profit: Array<{ threshold: number; profit: number }>
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new Error(`API request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),
  roiSimulation: (budget: number, threshold: number) =>
    request<RoiResponse>(
      `/api/roi-simulation?budget=${budget}&threshold=${threshold}`,
    ),
  metrics: () => request<MetricsResponse>('/api/metrics'),
  draftOutreach: (customer_id: string, budget: number, threshold: number) =>
    request<OutreachResponse>('/api/outreach/draft', {
      method: 'POST',
      body: JSON.stringify({ customer_id, budget, threshold }),
    }),
  approveCampaign: (campaign: Omit<CampaignRecord, 'timestamp'>) =>
    request<{ saved: boolean; campaign: CampaignRecord }>(
      '/api/campaigns/approve',
      {
        method: 'POST',
        body: JSON.stringify(campaign),
      },
    ),
  campaignHistory: () =>
    request<CampaignRecord[]>('/api/campaigns/history'),
}
