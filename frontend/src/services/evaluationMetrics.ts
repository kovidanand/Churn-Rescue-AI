import type { PolicySettings } from './policySettings'
import { simulateBudget, type ScoredCustomer } from './retentionEngine'

export interface DriftStatus {
  psi: number
  label: 'Stable' | 'Moderate Shift' | 'High Shift'
  guidance: string
}

export function computeDriftStatus(
  scores: number[],
  baselineBins: number[] | undefined,
): DriftStatus {
  if (!scores.length || !baselineBins || baselineBins.length !== 10) {
    return {
      psi: 0,
      label: 'Stable',
      guidance: 'Baseline score distribution unavailable for drift comparison.',
    }
  }
  const counts = new Array<number>(10).fill(0)
  for (const raw of scores) {
    const clamped = Math.min(0.9999, Math.max(0, raw))
    counts[Math.floor(clamped * 10)] += 1
  }
  const eps = 1e-4
  let psi = 0
  for (let i = 0; i < 10; i += 1) {
    const actualShare = Math.max(eps, counts[i] / scores.length)
    const baseShare = Math.max(eps, baselineBins[i])
    psi += (actualShare - baseShare) * Math.log(actualShare / baseShare)
  }
  const rounded = Math.round(psi * 1000) / 1000
  if (rounded < 0.1) {
    return {
      psi: rounded,
      label: 'Stable',
      guidance:
        'Live churn scores closely match the training distribution—no recalibration needed.',
    }
  }
  if (rounded < 0.25) {
    return {
      psi: rounded,
      label: 'Moderate Shift',
      guidance:
        'Customer mix is shifting—review subgroup calibration and plan a periodic retrain.',
    }
  }
  return {
    psi: rounded,
    label: 'High Shift',
    guidance:
      'Score distribution differs meaningfully from baseline—consider training a custom model on your recent labels.',
  }
}

export interface ThresholdSummary {
  threshold: number
  flaggedCount: number
  flaggedPct: number
  tp: number
  fp: number
  tn: number
  fn: number
  hasLabels: boolean
}

export function computeThresholdMetrics(
  rows: ScoredCustomer[],
  threshold: number,
): ThresholdSummary {
  const flaggedCount = rows.filter(
    (row) => row.churn_probability >= threshold,
  ).length
  return {
    threshold,
    flaggedCount,
    flaggedPct:
      rows.length > 0 ? Math.round((flaggedCount / rows.length) * 1000) / 10 : 0,
    tp: 0,
    fp: 0,
    tn: 0,
    fn: 0,
    hasLabels: false,
  }
}

export interface CohortInsightRow {
  group: string
  dimension: 'Contract' | 'Tenure' | 'Risk Tier'
  count: number
  avgRiskPct: number
  atRiskMrr: number
}

export function computeSegmentInsights(
  rows: ScoredCustomer[],
  threshold = 0.5,
): CohortInsightRow[] {
  const buckets = new Map<
    string,
    {
      dimension: 'Contract' | 'Tenure' | 'Risk Tier'
      group: string
      count: number
      riskSum: number
      atRiskMrr: number
    }
  >()

  const push = (
    dimension: 'Contract' | 'Tenure' | 'Risk Tier',
    group: string,
    row: ScoredCustomer,
  ) => {
    const key = `${dimension}:${group}`
    const existing = buckets.get(key)
    const atRisk = row.churn_probability >= threshold ? row.MonthlyCharges : 0
    if (existing) {
      existing.count += 1
      existing.riskSum += row.churn_probability
      existing.atRiskMrr += atRisk
    } else {
      buckets.set(key, {
        dimension,
        group,
        count: 1,
        riskSum: row.churn_probability,
        atRiskMrr: atRisk,
      })
    }
  }

  for (const row of rows) {
    push('Contract', row.Contract || 'Unknown', row)
    const tenureGroup =
      row.tenure <= 3
        ? '0–3 mo'
        : row.tenure <= 12
          ? '4–12 mo'
          : row.tenure <= 24
            ? '13–24 mo'
            : '25+ mo'
    push('Tenure', tenureGroup, row)
    const riskGroup =
      row.churn_probability >= 0.7
        ? 'High (≥ 70%)'
        : row.churn_probability >= 0.35
          ? 'Medium (35–69%)'
          : 'Low (< 35%)'
    push('Risk Tier', riskGroup, row)
  }

  return [...buckets.values()]
    .map((item) => ({
      group: item.group,
      dimension: item.dimension,
      count: item.count,
      avgRiskPct: Math.round((item.riskSum / item.count) * 100),
      atRiskMrr: Math.round(item.atRiskMrr),
    }))
    .sort((a, b) => b.atRiskMrr - a.atRiskMrr)
}

export interface PolicyProfitPoint {
  threshold: number
  profit: number
  targeted: number
  spend: number
}

export function computeProfitCurve(
  rows: ScoredCustomer[],
  policy: PolicySettings,
  budget: number,
): { points: PolicyProfitPoint[]; optimalThreshold: number; peakProfit: number } {
  const points: PolicyProfitPoint[] = []
  let optimalThreshold = 0.5
  let peakProfit = -Infinity

  for (let t = 0.1; t <= 0.901; t += 0.05) {
    const rounded = Math.round(t * 100) / 100
    const sim = simulateBudget(rows, budget, rounded, policy, 0)
    const profit = sim.summary.projected_net_savings
    points.push({
      threshold: rounded,
      profit,
      targeted: sim.summary.customers_targeted,
      spend: sim.summary.recommended_spend,
    })
    if (profit > peakProfit) {
      peakProfit = profit
      optimalThreshold = rounded
    }
  }

  return {
    points,
    optimalThreshold,
    peakProfit: peakProfit === -Infinity ? 0 : peakProfit,
  }
}
