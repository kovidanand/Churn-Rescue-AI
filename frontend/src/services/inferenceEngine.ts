export interface ModelWeights {
  model_type: 'logistic_regression'
  version: string
  engineered_features?: string[]
  feature_names: string[]
  source_features: string[]
  numeric_features: string[]
  categorical_features: string[]
  numeric: Record<
    string,
    { mean: number; scale: number; default: number }
  >
  categorical: Record<
    string,
    {
      categories: string[]
      default: string
      reference_share: Record<string, number>
    }
  >
  intercept: number
  coefficients: number[]
  platt_coef?: number
  platt_intercept?: number
  training_base_rate?: number
  baseline_score_distribution?: number[]
}

export type ColumnMapping = Record<string, string>
export type ConfidenceTier = 'High' | 'Medium' | 'Low'

export interface CustomerScore {
  churn_probability: number
  top_risk_reasons: string[]
  schema_coverage_pct: number
  domain_indicator: string
  exact_telco_schema: boolean
  confidence_tier: ConfidenceTier
  has_billing_issue: boolean
  prior_adjusted: boolean
  logit_contributions: Array<{ feature: string; contribution: number }>
}

export interface InferenceOptions {
  useExistingScore?: boolean
  expectedChurnRatePct?: number | null
}

const ADDON_SERVICE_COLUMNS = [
  'OnlineSecurity',
  'OnlineBackup',
  'DeviceProtection',
  'TechSupport',
  'StreamingTV',
  'StreamingMovies',
] as const

const HUMAN_LABELS: Record<string, string> = {
  tenure: 'Customer tenure (months)',
  MonthlyCharges: 'Monthly charges ($)',
  TotalCharges: 'Total charges ($)',
  SeniorCitizen: 'Senior citizen profile',
  avg_charge_ratio: 'Monthly bill above historical average',
  services_count: 'Active add-on services count',
  is_auto_pay: 'Manual payment method',
  is_new_monthly: 'New month-to-month account (≤ 12 mo)',
  'tenure_bucket_0-3m': 'Brand-new account (0–3 mo)',
  'tenure_bucket_4-12m': 'Early tenure account (4–12 mo)',
  'tenure_bucket_13-24m': 'Mid tenure account (13–24 mo)',
  'tenure_bucket_25m+': 'Long-term tenure (25+ mo)',
  'Contract_Month-to-month': 'Month-to-month contract',
  'Contract_One year': 'One-year contract',
  'Contract_Two year': 'Two-year contract',
  'InternetService_Fiber optic': 'Fiber optic internet',
  'InternetService_DSL': 'DSL internet',
  'TechSupport_No': 'No tech support',
  'PaymentMethod_Electronic check': 'Electronic check payment',
}

export function applyPriorOddsShift(
  logit: number,
  orgRate: number,
  trainRate: number,
): number {
  const piOrg = Math.min(0.999, Math.max(0.001, orgRate))
  const piTrain = Math.min(0.999, Math.max(0.001, trainRate))
  const shift = Math.log((piOrg / (1 - piOrg)) / (piTrain / (1 - piTrain)))
  return logit + shift
}

function detectBillingIssue(
  rawRow: Record<string, unknown>,
  mapping: ColumnMapping,
): boolean {
  const col = mapping.billing_issue
  const raw = col && col in rawRow ? rawRow[col] : rawRow.billing_issue
  if (raw === null || raw === undefined) return false
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw > 0
  const text = String(raw).trim().toLowerCase()
  if (!text || ['0', 'false', 'no', 'n', 'none', 'paid', 'ok'].includes(text)) {
    return false
  }
  return ['1', 'true', 'yes', 'y', 'failed', 'past_due', 'dunning', 'overdue', 'declined'].some(
    (token) => text.includes(token),
  )
}

function sigmoid(logit: number): number {
  if (logit >= 0) return 1 / (1 + Math.exp(-logit))
  const expLogit = Math.exp(logit)
  return expLogit / (1 + expLogit)
}

function getRawValue(
  rawRow: Record<string, unknown>,
  mapping: ColumnMapping,
  sourceFeature: string,
): unknown {
  const sourceColumn = mapping[sourceFeature]
  if (sourceColumn && sourceColumn in rawRow) return rawRow[sourceColumn]
  return rawRow[sourceFeature]
}

function hasValue(value: unknown): boolean {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

function deriveEngineeredFeatures(
  rawRow: Record<string, unknown>,
  mapping: ColumnMapping,
): Record<string, unknown> {
  const derived: Record<string, unknown> = { ...rawRow }

  const rawTenure = getRawValue(rawRow, mapping, 'tenure')
  const rawMonthly = getRawValue(rawRow, mapping, 'MonthlyCharges')
  const rawTotal = getRawValue(rawRow, mapping, 'TotalCharges')
  const rawContract = getRawValue(rawRow, mapping, 'Contract')
  const rawPayment = getRawValue(rawRow, mapping, 'PaymentMethod')

  const tenureNum =
    hasValue(rawTenure) && Number.isFinite(Number(rawTenure))
      ? Number(rawTenure)
      : null
  const monthlyNum =
    hasValue(rawMonthly) && Number.isFinite(Number(rawMonthly))
      ? Number(rawMonthly)
      : null
  const totalNum =
    hasValue(rawTotal) && Number.isFinite(Number(rawTotal))
      ? Number(rawTotal)
      : null

  if (!hasValue(derived.avg_charge_ratio)) {
    if (tenureNum === 0) {
      derived.avg_charge_ratio = 1.0
    } else if (tenureNum !== null && monthlyNum !== null && totalNum !== null) {
      const denom = Math.max(totalNum / Math.max(tenureNum, 1), 1)
      derived.avg_charge_ratio = monthlyNum / denom
    }
  }

  if (!hasValue(derived.services_count)) {
    const anyAddonPresent = ADDON_SERVICE_COLUMNS.some((col) =>
      hasValue(getRawValue(rawRow, mapping, col)),
    )
    if (anyAddonPresent) {
      derived.services_count = ADDON_SERVICE_COLUMNS.reduce((sum, col) => {
        const val = getRawValue(rawRow, mapping, col)
        return sum + (String(val ?? '') === 'Yes' ? 1 : 0)
      }, 0)
    }
  }

  if (!hasValue(derived.tenure_bucket) && tenureNum !== null) {
    derived.tenure_bucket =
      tenureNum <= 3
        ? '0-3m'
        : tenureNum <= 12
          ? '4-12m'
          : tenureNum <= 24
            ? '13-24m'
            : '25m+'
  }

  if (!hasValue(derived.is_auto_pay) && hasValue(rawPayment)) {
    derived.is_auto_pay = String(rawPayment)
      .toLowerCase()
      .includes('automatic')
      ? 1
      : 0
  }

  if (
    !hasValue(derived.is_new_monthly) &&
    hasValue(rawContract) &&
    tenureNum !== null
  ) {
    derived.is_new_monthly =
      String(rawContract) === 'Month-to-month' && tenureNum <= 12 ? 1 : 0
  }

  return derived
}

function readableFeatureName(featureName: string): string {
  const cleaned = featureName
    .replace(/^numeric__/, '')
    .replace(/^categorical__/, '')
  if (cleaned in HUMAN_LABELS) return HUMAN_LABELS[cleaned]
  return cleaned
    .replace(/_/g, ' ')
    .replace(/\b([A-Z])/g, ' $1')
    .replace(/\s+/g, ' ')
    .trim()
}

function reasonForFeature(featureName: string): string {
  const cleaned = featureName
    .replace(/^numeric__/, '')
    .replace(/^categorical__/, '')
  if (cleaned in HUMAN_LABELS) return HUMAN_LABELS[cleaned]
  const readable = readableFeatureName(featureName)
  if (featureName.startsWith('numeric__')) {
    return `Higher ${readable}`
  }
  return `${readable} profile`
}

function parseCategoricalFeature(
  featureName: string,
  weights: ModelWeights,
): { sourceFeature: string; category: string } | null {
  const encoded = featureName.slice('categorical__'.length)
  const sourceFeature = [...weights.categorical_features]
    .sort((a, b) => b.length - a.length)
    .find((candidate) => encoded.startsWith(`${candidate}_`))
  if (!sourceFeature) return null
  return {
    sourceFeature,
    category: encoded.slice(sourceFeature.length + 1),
  }
}

function transformedValue(
  enrichedRow: Record<string, unknown>,
  mapping: ColumnMapping,
  featureName: string,
  weights: ModelWeights,
): number {
  if (featureName.startsWith('numeric__')) {
    const sourceFeature = featureName.slice('numeric__'.length)
    const config = weights.numeric[sourceFeature]
    if (!config) return 0
    const rawValue = getRawValue(enrichedRow, mapping, sourceFeature)
    const value =
      hasValue(rawValue) && Number.isFinite(Number(rawValue))
        ? Number(rawValue)
        : config.default
    return (value - config.mean) / config.scale
  }

  const parsed = parseCategoricalFeature(featureName, weights)
  if (!parsed) return 0
  const config = weights.categorical[parsed.sourceFeature]
  const rawValue = getRawValue(enrichedRow, mapping, parsed.sourceFeature)
  const selected = hasValue(rawValue)
    ? String(rawValue)
    : config.default
  return selected === parsed.category ? 1 : 0
}

function calculateCoverage(
  enrichedRow: Record<string, unknown>,
  mapping: ColumnMapping,
  weights: ModelWeights,
): { pct: number; exactTelcoSchema: boolean } {
  const featureVariance = new Map<string, number>()
  weights.feature_names.forEach((featureName, index) => {
    const sourceFeature = featureName.startsWith('numeric__')
      ? featureName.slice('numeric__'.length)
      : parseCategoricalFeature(featureName, weights)?.sourceFeature
    if (!sourceFeature) return
    featureVariance.set(
      sourceFeature,
      (featureVariance.get(sourceFeature) ?? 0) +
        weights.coefficients[index] ** 2,
    )
  })

  const totalVariance = [...featureVariance.values()].reduce(
    (sum, value) => sum + value,
    0,
  )
  const presentVariance = [...featureVariance.entries()].reduce(
    (sum, [sourceFeature, variance]) => {
      const sourceColumn = mapping[sourceFeature]
      const present =
        (sourceColumn ? hasValue(enrichedRow[sourceColumn]) : false) ||
        hasValue(enrichedRow[sourceFeature])
      return sum + (present ? variance : 0)
    },
    0,
  )
  const exactTelcoSchema = weights.source_features.every(
    (sourceFeature) =>
      (mapping[sourceFeature] ?? sourceFeature) === sourceFeature &&
      hasValue(enrichedRow[sourceFeature]),
  )
  return {
    pct:
      totalVariance > 0
        ? Math.round((presentVariance / totalVariance) * 1000) / 10
        : 100,
    exactTelcoSchema,
  }
}

function existingScore(
  rawRow: Record<string, unknown>,
  mapping: ColumnMapping,
): number | null {
  const sourceColumn = mapping.churn_probability ?? mapping.churnProbability
  const rawValue =
    sourceColumn && sourceColumn in rawRow
      ? rawRow[sourceColumn]
      : rawRow.churn_probability
  const value = Number(rawValue)
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null
}

export function scoreCustomerRow(
  rawRow: Record<string, unknown>,
  mapping: ColumnMapping,
  weights: ModelWeights,
  options: InferenceOptions = {},
): CustomerScore {
  const existing = options.useExistingScore
    ? existingScore(rawRow, mapping)
    : null
  const enrichedRow = deriveEngineeredFeatures(rawRow, mapping)
  const coverage = calculateCoverage(enrichedRow, mapping, weights)

  let logit = weights.intercept
  let oodCount = 0
  const contributions: Array<{ feature: string; contribution: number }> = []
  weights.feature_names.forEach((featureName, index) => {
    const value = transformedValue(enrichedRow, mapping, featureName, weights)
    if (featureName.startsWith('numeric__') && Math.abs(value) > 3) {
      oodCount += 1
    }
    const contribution = weights.coefficients[index] * value
    logit += contribution
    contributions.push({ feature: featureName, contribution })
  })

  if (
    typeof weights.platt_coef === 'number' &&
    typeof weights.platt_intercept === 'number'
  ) {
    logit = weights.platt_coef * logit + weights.platt_intercept
  }

  let priorAdjusted = false
  if (
    typeof options.expectedChurnRatePct === 'number' &&
    Number.isFinite(options.expectedChurnRatePct) &&
    existing === null
  ) {
    const trainRate = weights.training_base_rate ?? 0.2654
    logit = applyPriorOddsShift(
      logit,
      options.expectedChurnRatePct / 100,
      trainRate,
    )
    priorAdjusted = true
  }

  const confidenceTier: ConfidenceTier =
    coverage.pct >= 80 && oodCount <= 1
      ? 'High'
      : coverage.pct >= 55 && oodCount <= 2
        ? 'Medium'
        : 'Low'

  const hasBillingIssue = detectBillingIssue(rawRow, mapping)
  const probability = existing ?? sigmoid(logit)
  const topRiskReasons = contributions
    .filter((item) => item.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 3)
    .map((item) => reasonForFeature(item.feature))

  return {
    churn_probability: Math.round(probability * 1_000_000) / 1_000_000,
    top_risk_reasons:
      topRiskReasons.length > 0
        ? topRiskReasons
        : ['No positive model risk driver in this row'],
    schema_coverage_pct: coverage.pct,
    domain_indicator: coverage.exactTelcoSchema
      ? 'Exact Telco Schema'
      : `Transfer Scoring · ${coverage.pct}% matched`,
    exact_telco_schema: coverage.exactTelcoSchema,
    confidence_tier: confidenceTier,
    has_billing_issue: hasBillingIssue,
    prior_adjusted: priorAdjusted,
    logit_contributions: contributions,
  }
}
