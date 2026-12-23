export interface ModelWeights {
  model_type: 'logistic_regression'
  version: string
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
}

export type ColumnMapping = Record<string, string>

export interface CustomerScore {
  churn_probability: number
  top_risk_reasons: string[]
  schema_coverage_pct: number
  domain_indicator: string
  exact_telco_schema: boolean
  logit_contributions: Array<{ feature: string; contribution: number }>
}

export interface InferenceOptions {
  useExistingScore?: boolean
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

function readableFeatureName(featureName: string): string {
  const raw = featureName
    .replace(/^numeric__/, '')
    .replace(/^categorical__/, '')
    .replace(/_/g, ' ')
  return raw
    .replace(/\b([A-Z])/g, ' $1')
    .replace(/\s+/g, ' ')
    .trim()
}

function reasonForFeature(featureName: string): string {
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
  rawRow: Record<string, unknown>,
  mapping: ColumnMapping,
  featureName: string,
  weights: ModelWeights,
): number {
  if (featureName.startsWith('numeric__')) {
    const sourceFeature = featureName.slice('numeric__'.length)
    const config = weights.numeric[sourceFeature]
    if (!config) return 0
    const rawValue = getRawValue(rawRow, mapping, sourceFeature)
    const value =
      hasValue(rawValue) && Number.isFinite(Number(rawValue))
        ? Number(rawValue)
        : config.default
    return (value - config.mean) / config.scale
  }

  const parsed = parseCategoricalFeature(featureName, weights)
  if (!parsed) return 0
  const config = weights.categorical[parsed.sourceFeature]
  const rawValue = getRawValue(rawRow, mapping, parsed.sourceFeature)
  const selected = hasValue(rawValue)
    ? String(rawValue)
    : config.default
  return selected === parsed.category ? 1 : 0
}

function calculateCoverage(
  rawRow: Record<string, unknown>,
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
        (sourceColumn ? hasValue(rawRow[sourceColumn]) : false) ||
        hasValue(rawRow[sourceFeature])
      return sum + (present ? variance : 0)
    },
    0,
  )
  const exactTelcoSchema =
    weights.source_features.every(
      (sourceFeature) =>
        (mapping[sourceFeature] ?? sourceFeature) === sourceFeature &&
        hasValue(rawRow[sourceFeature]),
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
  const coverage = calculateCoverage(rawRow, mapping, weights)

  let logit = weights.intercept
  const contributions: Array<{ feature: string; contribution: number }> = []
  weights.feature_names.forEach((featureName, index) => {
    const value = transformedValue(rawRow, mapping, featureName, weights)
    const contribution = weights.coefficients[index] * value
    logit += contribution
    contributions.push({ feature: featureName, contribution })
  })

  const probability =
    existing ?? sigmoid(logit)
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
    logit_contributions: contributions,
  }
}
