import { computeProfitCurve, type DriftStatus } from './evaluationMetrics'
import type { PolicySettings } from './policySettings'
import type { ScoredCustomer } from './retentionEngine'

export interface InsightCard {
  id: string
  category: string
  headline: string
  detail: string
  tone: 'emerald' | 'amber' | 'crimson' | 'neutral'
  actionThreshold?: number
}

export interface TenureHazardBucket {
  bucket: string
  count: number
  mrr: number
  avgRiskPct: number
}

export interface HoldoutSignificanceResult {
  status:
    | 'Not enough data yet'
    | 'Statistically significant at α=0.05'
    | 'Directionally positive — not significant'
    | 'No measurable lift'
  offeredN: number
  holdoutN: number
  offeredRate: number
  holdoutRate: number
  liftPts: number
  zScore: number
  pValue: number
  ciLowPts: number
  ciHighPts: number
  recommendedPerGroup: number
}

const money = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)

/**
 * Abramowitz & Stegun approximation for erf(x), accurate to < 1.5e-7.
 */
function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1
  const ax = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * ax)
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax)
  return sign * y
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2))
}

export function computeHoldoutSignificance(
  offeredRetained: number,
  offeredTotal: number,
  holdoutRetained: number,
  holdoutTotal: number,
  targetLift = 0.05,
): HoldoutSignificanceResult {
  const pO = offeredTotal > 0 ? offeredRetained / offeredTotal : 0
  const pH = holdoutTotal > 0 ? holdoutRetained / holdoutTotal : 0
  const lift = pO - pH

  // 80% power, two-sided alpha=0.05 sample-size estimate per group
  const baseline = Math.min(0.9, Math.max(0.1, pH > 0 ? pH : 0.7))
  const p2 = Math.min(0.98, baseline + targetLift)
  const pBar = (baseline + p2) / 2
  const zAlpha = 1.96
  const zBeta = 0.84
  const numerator =
    (zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) +
      zBeta * Math.sqrt(baseline * (1 - baseline) + p2 * (1 - p2))) **
    2
  const recommendedPerGroup = Math.max(
    30,
    Math.ceil(numerator / (targetLift * targetLift)),
  )

  if (offeredTotal < 5 || holdoutTotal < 5) {
    return {
      status: 'Not enough data yet',
      offeredN: offeredTotal,
      holdoutN: holdoutTotal,
      offeredRate: pO,
      holdoutRate: pH,
      liftPts: Math.round(lift * 1000) / 10,
      zScore: 0,
      pValue: 1,
      ciLowPts: 0,
      ciHighPts: 0,
      recommendedPerGroup,
    }
  }

  const pooled = (offeredRetained + holdoutRetained) / (offeredTotal + holdoutTotal)
  const sePooled = Math.sqrt(
    pooled * (1 - pooled) * (1 / offeredTotal + 1 / holdoutTotal),
  )
  const zScore = sePooled > 0 ? lift / sePooled : 0
  const pValue = Math.min(1, Math.max(0, 2 * (1 - normalCdf(Math.abs(zScore)))))

  const seUnpooled = Math.sqrt(
    (pO * (1 - pO)) / offeredTotal + (pH * (1 - pH)) / holdoutTotal,
  )
  const ciLow = lift - 1.96 * seUnpooled
  const ciHigh = lift + 1.96 * seUnpooled

  let status: HoldoutSignificanceResult['status'] = 'No measurable lift'
  if (pValue < 0.05 && lift > 0) {
    status = 'Statistically significant at α=0.05'
  } else if (lift > 0.01) {
    status = 'Directionally positive — not significant'
  }

  return {
    status,
    offeredN: offeredTotal,
    holdoutN: holdoutTotal,
    offeredRate: pO,
    holdoutRate: pH,
    liftPts: Math.round(lift * 1000) / 10,
    zScore: Math.round(zScore * 100) / 100,
    pValue: Math.round(pValue * 10000) / 10000,
    ciLowPts: Math.round(ciLow * 1000) / 10,
    ciHighPts: Math.round(ciHigh * 1000) / 10,
    recommendedPerGroup,
  }
}

export function computeTenureHazardBuckets(
  rows: ScoredCustomer[],
): TenureHazardBucket[] {
  const defs = [
    { label: '0–1m', match: (t: number) => t <= 1 },
    { label: '1–3m', match: (t: number) => t > 1 && t <= 3 },
    { label: '4–6m', match: (t: number) => t > 3 && t <= 6 },
    { label: '7–12m', match: (t: number) => t > 6 && t <= 12 },
    { label: '13–24m', match: (t: number) => t > 12 && t <= 24 },
    { label: '25m+', match: (t: number) => t > 24 },
  ]
  return defs.map((def) => {
    const matched = rows.filter((r) => def.match(r.tenure))
    const mrr = matched.reduce((sum, r) => sum + r.MonthlyCharges, 0)
    const avgRisk = matched.length
      ? matched.reduce((sum, r) => sum + r.churn_probability, 0) / matched.length
      : 0
    return {
      bucket: def.label,
      count: matched.length,
      mrr: Math.round(mrr),
      avgRiskPct: Math.round(avgRisk * 1000) / 10,
    }
  })
}

export function generateInsights(params: {
  rows: ScoredCustomer[]
  policy: PolicySettings
  budget: number
  threshold: number
  isTelco: boolean
  drift?: DriftStatus
}): InsightCard[] {
  const { rows, policy, budget, threshold, isTelco, drift } = params
  if (!rows.length) return []

  const insights: InsightCard[] = []
  const atRisk = rows.filter((r) => r.churn_probability >= threshold)
  const totalAtRiskMrr = atRisk.reduce((s, r) => s + r.MonthlyCharges, 0)

  // 1. Revenue Concentration (top 20% of highest-risk accounts)
  if (atRisk.length >= 5 && totalAtRiskMrr > 0) {
    const sorted = [...atRisk].sort(
      (a, b) => b.churn_probability * b.MonthlyCharges - a.churn_probability * a.MonthlyCharges,
    )
    const topK = Math.max(1, Math.ceil(sorted.length * 0.2))
    const topMrr = sorted.slice(0, topK).reduce((s, r) => s + r.MonthlyCharges, 0)
    const share = Math.round((topMrr / totalAtRiskMrr) * 100)
    insights.push({
      id: 'concentration',
      category: 'Revenue Concentration',
      headline: `Top 20% hold ${share}% of at-risk MRR`,
      detail: `${topK} highest-value at-risk accounts represent ${money(topMrr)} of ${money(totalAtRiskMrr)} at risk.`,
      tone: 'crimson',
    })
  }

  // 2. Highest-Risk Cohort by Contract
  const byContract = new Map<string, number>()
  for (const r of atRisk) {
    const k = r.Contract || 'Unknown'
    byContract.set(k, (byContract.get(k) ?? 0) + r.MonthlyCharges)
  }
  const topContract = [...byContract.entries()].sort((a, b) => b[1] - a[1])[0]
  if (topContract && totalAtRiskMrr > 0) {
    const pct = Math.round((topContract[1] / totalAtRiskMrr) * 100)
    insights.push({
      id: 'cohort',
      category: 'Highest-Risk Cohort',
      headline: `${topContract[0]} drives ${pct}% of churn MRR`,
      detail: `${money(topContract[1])} MRR sits in this contract cohort above threshold ${threshold.toFixed(2)}.`,
      tone: 'neutral',
    })
  }

  // 3. Threshold Gap
  const curve = computeProfitCurve(rows, policy, budget)
  const currentPoint = curve.points.reduce((best, p) =>
    Math.abs(p.threshold - threshold) < Math.abs(best.threshold - threshold) ? p : best,
  )
  const gap = Math.round(curve.peakProfit - (currentPoint?.profit ?? 0))
  if (gap > 25 && Math.abs(curve.optimalThreshold - threshold) >= 0.04) {
    insights.push({
      id: 'threshold-gap',
      category: 'Profit Peak Gap',
      headline: `+${money(gap)} gain at ${curve.optimalThreshold.toFixed(2)}`,
      detail: `Moving threshold from ${threshold.toFixed(2)} to ${curve.optimalThreshold.toFixed(2)} improves projected net saved.`,
      tone: 'emerald',
      actionThreshold: curve.optimalThreshold,
    })
  }

  // 4. Dunning Opportunity
  const dunningRows = rows.filter((r) => r.has_billing_issue)
  if (dunningRows.length > 0) {
    const dunningMrr = dunningRows.reduce((s, r) => s + r.MonthlyCharges, 0)
    insights.push({
      id: 'dunning',
      category: 'Dunning Recovery',
      headline: `${dunningRows.length} accounts with payment issues`,
      detail: `${money(dunningMrr)} MRR flagged for involuntary/dunning recovery before discounts.`,
      tone: 'amber',
    })
  }

  // 5. Calibration / Drift Gap
  if (!isTelco && policy.expectedChurnRatePct === null) {
    insights.push({
      id: 'prior-gap',
      category: 'Calibration Tip',
      headline: 'Base-rate prior unset for custom data',
      detail: 'Set Expected Org Churn % in Policy Settings if your real churn differs from Telco (~26.5%).',
      tone: 'amber',
    })
  } else if (drift && drift.label !== 'Stable') {
    insights.push({
      id: 'drift-gap',
      category: 'Drift Notice',
      headline: `PSI ${drift.psi.toFixed(3)} (${drift.label})`,
      detail: drift.guidance,
      tone: drift.label === 'High Shift' ? 'crimson' : 'amber',
    })
  }

  return insights.slice(0, 5)
}
