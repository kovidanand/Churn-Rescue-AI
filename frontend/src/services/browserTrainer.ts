import type {
  ColumnMapping,
  ModelWeights,
} from './inferenceEngine'

export interface ReliabilityBin {
  bin_label: string
  mean_predicted: number
  actual_rate: number
  count: number
}

export interface TrainingMetrics {
  roc_auc: number
  pr_auc: number
  brier_score: number
  top_decile_lift: number
  precision: number
  recall: number
  sample_size: number
  positive_rate: number
  reliability_bins: ReliabilityBin[]
}

export interface TrainingResult {
  weights: ModelWeights
  metrics: TrainingMetrics
  warning?: string
}

export interface TrainingOptions {
  classBalancing?: boolean
  maxRows?: number
  topKCategories?: number
}

const EXCLUDED_MAPPING_FIELDS = new Set([
  'customerID',
  'churn_probability',
  'churn_label',
])

function parseLabel(value: unknown): 0 | 1 | null {
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'number') {
    if (value === 0 || value === 1) return value
    return null
  }
  const normalized = String(value ?? '').trim().toLowerCase()
  if (['1', 'true', 'yes', 'y', 'churn', 'churned'].includes(normalized)) {
    return 1
  }
  if (['0', 'false', 'no', 'n', 'active', 'retained'].includes(normalized)) {
    return 0
  }
  return null
}

function seededShuffle<T>(values: T[], seed = 42): T[] {
  const copy = [...values]
  let state = seed >>> 0
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0
    const swapIndex = state % (index + 1)
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

function stratifiedSplit<T>(
  rows: T[],
  label: (row: T) => 0 | 1,
): { train: T[]; holdout: T[] } {
  const positives = seededShuffle(rows.filter((row) => label(row) === 1))
  const negatives = seededShuffle(rows.filter((row) => label(row) === 0))
  if (positives.length < 2 || negatives.length < 2) {
    throw new Error(
      'Custom training needs at least two rows in each churn class.',
    )
  }
  const positiveHoldout = Math.max(1, Math.floor(positives.length * 0.2))
  const negativeHoldout = Math.max(1, Math.floor(negatives.length * 0.2))
  const holdout = [
    ...positives.slice(0, positiveHoldout),
    ...negatives.slice(0, negativeHoldout),
  ]
  const train = [
    ...positives.slice(positiveHoldout),
    ...negatives.slice(negativeHoldout),
  ]
  return {
    train: seededShuffle(train),
    holdout: seededShuffle(holdout),
  }
}

function sourceValue(
  row: Record<string, unknown>,
  mapping: ColumnMapping,
  feature: string,
): unknown {
  const sourceColumn = mapping[feature]
  return sourceColumn && sourceColumn in row ? row[sourceColumn] : row[feature]
}

function numericRatio(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  feature: string,
): number {
  const values = rows
    .map((row) => sourceValue(row, mapping, feature))
    .filter((value) => value !== null && value !== undefined && String(value).trim())
  if (!values.length) return 0
  return (
    values.filter((value) => Number.isFinite(Number(value))).length /
    values.length
  )
}

function sigmoid(logit: number): number {
  if (logit >= 0) return 1 / (1 + Math.exp(-logit))
  const expLogit = Math.exp(logit)
  return expLogit / (1 + expLogit)
}

function rocAuc(labels: number[], probabilities: number[]): number {
  const pairs = labels
    .map((label, index) => ({ label, probability: probabilities[index] }))
    .sort((a, b) => a.probability - b.probability)
  let positiveRank = 0
  let totalPositive = 0
  let totalNegative = 0
  let index = 0
  while (index < pairs.length) {
    let end = index + 1
    while (
      end < pairs.length &&
      pairs[end].probability === pairs[index].probability
    ) {
      end += 1
    }
    const rank = ((index + 1) + end) / 2
    for (let pairIndex = index; pairIndex < end; pairIndex += 1) {
      if (pairs[pairIndex].label === 1) {
        positiveRank += rank
        totalPositive += 1
      } else {
        totalNegative += 1
      }
    }
    index = end
  }
  if (!totalPositive || !totalNegative) return 0.5
  return (
    (positiveRank - (totalPositive * (totalPositive + 1)) / 2) /
    (totalPositive * totalNegative)
  )
}

function averagePrecision(labels: number[], probabilities: number[]): number {
  const pairs = labels
    .map((label, index) => ({ label, probability: probabilities[index] }))
    .sort((a, b) => b.probability - a.probability)
  const totalPos = labels.reduce((sum, l) => sum + l, 0)
  if (!totalPos) return 0
  let tp = 0
  let ap = 0
  for (let i = 0; i < pairs.length; i += 1) {
    if (pairs[i].label === 1) {
      tp += 1
      ap += tp / (i + 1)
    }
  }
  return ap / totalPos
}

function brierScore(labels: number[], probabilities: number[]): number {
  if (!labels.length) return 0
  return (
    labels.reduce((sum, label, i) => sum + (probabilities[i] - label) ** 2, 0) /
    labels.length
  )
}

function topDecileLift(labels: number[], probabilities: number[]): number {
  if (!labels.length) return 1
  const baseRate = labels.reduce((sum, l) => sum + l, 0) / labels.length
  if (baseRate <= 0) return 1
  const k = Math.max(1, Math.ceil(labels.length * 0.1))
  const top = labels
    .map((label, i) => ({ label, p: probabilities[i] }))
    .sort((a, b) => b.p - a.p)
    .slice(0, k)
  const topRate = top.reduce((sum, item) => sum + item.label, 0) / top.length
  return topRate / baseRate
}

function reliabilityBins(
  labels: number[],
  probabilities: number[],
  bins = 5,
): ReliabilityBin[] {
  const result: ReliabilityBin[] = []
  for (let i = 0; i < bins; i += 1) {
    const lo = i / bins
    const hi = (i + 1) / bins
    const matched = labels
      .map((label, idx) => ({ label, p: probabilities[idx] }))
      .filter((item) =>
        i === bins - 1 ? item.p >= lo && item.p <= hi : item.p >= lo && item.p < hi,
      )
    if (!matched.length) continue
    result.push({
      bin_label: `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`,
      mean_predicted:
        matched.reduce((s, x) => s + x.p, 0) / matched.length,
      actual_rate:
        matched.reduce((s, x) => s + x.label, 0) / matched.length,
      count: matched.length,
    })
  }
  return result
}

function awaitFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export async function trainCustomModel(
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping,
  labelColumn: string,
  options: TrainingOptions = {},
): Promise<TrainingResult> {
  const maxRows = options.maxRows ?? 15_000
  const topK = options.topKCategories ?? 20
  let trainingRows = rawRows
  let warning: string | undefined
  if (rawRows.length > maxRows) {
    trainingRows = seededShuffle(rawRows).slice(0, maxRows)
    warning = `Training capped at ${maxRows.toLocaleString()} rows to keep the browser responsive.`
  }

  const labeled = trainingRows
    .map((row) => ({
      row,
      label: parseLabel(row[labelColumn]),
    }))
    .filter(
      (
        item,
      ): item is {
        row: Record<string, unknown>
        label: 0 | 1
      } => item.label !== null,
    )
  if (labeled.length < 8) {
    throw new Error('Custom training needs at least 8 labeled rows.')
  }
  if (!warning && labeled.length < 200) {
    warning = `Small sample size (${labeled.length} labeled rows). Collect 200+ rows for stable calibration.`
  }

  const split = stratifiedSplit(labeled, (item) => item.label)
  const sourceFeatures = Object.keys(mapping).filter(
    (feature) =>
      !EXCLUDED_MAPPING_FIELDS.has(feature) &&
      feature !== labelColumn &&
      mapping[feature],
  )
  if (!sourceFeatures.length) {
    throw new Error('Map at least one feature before custom training.')
  }

  const numericFeatures = sourceFeatures.filter(
    (feature) => numericRatio(
      split.train.map((item) => item.row),
      mapping,
      feature,
    ) >= 0.8,
  )
  const categoricalFeatures = sourceFeatures.filter(
    (feature) => !numericFeatures.includes(feature),
  )

  const numeric: ModelWeights['numeric'] = {}
  for (const feature of numericFeatures) {
    const values = split.train
      .map((item) => Number(sourceValue(item.row, mapping, feature)))
      .filter(Number.isFinite)
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    const variance =
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
      values.length
    const scale = Math.sqrt(variance) || 1
    numeric[feature] = { mean, scale, default: mean }
  }

  const categorical: ModelWeights['categorical'] = {}
  for (const feature of categoricalFeatures) {
    const counts = new Map<string, number>()
    for (const item of split.train) {
      const value = sourceValue(item.row, mapping, feature)
      if (value === null || value === undefined || String(value).trim() === '') {
        continue
      }
      const category = String(value)
      counts.set(category, (counts.get(category) ?? 0) + 1)
    }
    const categories = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, topK)
      .map(([category]) => category)
    const defaultCategory = categories[0] ?? ''
    const total = [...counts.values()].reduce((sum, value) => sum + value, 0)
    categorical[feature] = {
      categories,
      default: defaultCategory,
      reference_share: Object.fromEntries(
        categories.map((category) => [
          category,
          (counts.get(category) ?? 0) / Math.max(total, 1),
        ]),
      ),
    }
  }

  const featureNames: string[] = []
  for (const feature of numericFeatures) {
    featureNames.push(`numeric__${feature}`)
  }
  for (const feature of categoricalFeatures) {
    for (const category of categorical[feature].categories) {
      featureNames.push(`categorical__${feature}_${category}`)
    }
  }

  const transform = (
    row: Record<string, unknown>,
  ): number[] => {
    const vector: number[] = []
    for (const feature of numericFeatures) {
      const rawValue = sourceValue(row, mapping, feature)
      const value =
        rawValue !== null &&
        rawValue !== undefined &&
        Number.isFinite(Number(rawValue))
          ? Number(rawValue)
          : numeric[feature].default
      vector.push((value - numeric[feature].mean) / numeric[feature].scale)
    }
    for (const feature of categoricalFeatures) {
      const rawValue = sourceValue(row, mapping, feature)
      const selected =
        rawValue === null ||
        rawValue === undefined ||
        String(rawValue).trim() === ''
          ? categorical[feature].default
          : String(rawValue)
      for (const category of categorical[feature].categories) {
        vector.push(selected === category ? 1 : 0)
      }
    }
    return vector
  }

  const trainX = split.train.map((item) => transform(item.row))
  const trainY = split.train.map((item) => item.label)
  const coefficients = featureNames.map(() => 0)
  let intercept = 0
  const positiveCount = trainY.filter((label) => label === 1).length
  const negativeCount = trainY.length - positiveCount
  const positiveWeight =
    options.classBalancing === false
      ? 1
      : trainY.length / Math.max(positiveCount * 2, 1)
  const negativeWeight =
    options.classBalancing === false
      ? 1
      : trainY.length / Math.max(negativeCount * 2, 1)

  for (let epoch = 0; epoch < 300; epoch += 1) {
    const learningRate = 0.1 / (1 + epoch / 80)
    const gradient = featureNames.map(() => 0)
    let interceptGradient = 0
    for (let rowIndex = 0; rowIndex < trainX.length; rowIndex += 1) {
      const row = trainX[rowIndex]
      let logit = intercept
      for (let column = 0; column < row.length; column += 1) {
        logit += row[column] * coefficients[column]
      }
      const error = sigmoid(logit) - trainY[rowIndex]
      const weight = trainY[rowIndex] === 1 ? positiveWeight : negativeWeight
      interceptGradient += error * weight
      for (let column = 0; column < row.length; column += 1) {
        gradient[column] += error * weight * row[column]
      }
      if (rowIndex > 0 && rowIndex % 256 === 0) await awaitFrame()
    }
    intercept -= learningRate * (interceptGradient / trainX.length)
    for (let column = 0; column < coefficients.length; column += 1) {
      const l2 = 0.002 * coefficients[column]
      coefficients[column] -=
        learningRate *
        (gradient[column] / trainX.length + l2)
    }
  }

  const holdoutProbabilities = split.holdout.map((item) => {
    let logit = intercept
    const vector = transform(item.row)
    vector.forEach((value, index) => {
      logit += value * coefficients[index]
    })
    return sigmoid(logit)
  })
  const holdoutLabels: Array<0 | 1> = split.holdout.map(
    (item) => item.label,
  )
  const predictions: Array<0 | 1> = holdoutProbabilities.map(
    (probability) => (probability >= 0.5 ? 1 : 0),
  )
  const truePositive = predictions.reduce<number>(
    (sum, prediction, index) =>
      sum + (prediction === 1 && holdoutLabels[index] === 1 ? 1 : 0),
    0,
  )
  const falsePositive = predictions.reduce<number>(
    (sum, prediction, index) =>
      sum + (prediction === 1 && holdoutLabels[index] === 0 ? 1 : 0),
    0,
  )
  const falseNegative = predictions.reduce<number>(
    (sum, prediction, index) =>
      sum + (prediction === 0 && holdoutLabels[index] === 1 ? 1 : 0),
    0,
  )

  const weights: ModelWeights = {
    model_type: 'logistic_regression',
    version: 'custom-v1',
    feature_names: featureNames,
    source_features: sourceFeatures,
    numeric_features: numericFeatures,
    categorical_features: categoricalFeatures,
    numeric,
    categorical,
    intercept,
    coefficients,
  }

  return {
    weights,
    metrics: {
      roc_auc: rocAuc(holdoutLabels, holdoutProbabilities),
      pr_auc: averagePrecision(holdoutLabels, holdoutProbabilities),
      brier_score: brierScore(holdoutLabels, holdoutProbabilities),
      top_decile_lift: topDecileLift(holdoutLabels, holdoutProbabilities),
      precision:
        truePositive / Math.max(truePositive + falsePositive, 1),
      recall:
        truePositive / Math.max(truePositive + falseNegative, 1),
      sample_size: split.holdout.length,
      positive_rate:
        holdoutLabels.reduce<number>((sum, label) => sum + label, 0) /
        split.holdout.length,
      reliability_bins: reliabilityBins(holdoutLabels, holdoutProbabilities, 5),
    },
    warning,
  }
}
