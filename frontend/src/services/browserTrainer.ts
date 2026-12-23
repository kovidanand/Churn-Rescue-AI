import type { ColumnMapping, ModelWeights } from './inferenceEngine'

export interface ReliabilityBin {
  bin_label: string
  mean_predicted: number
  actual_rate: number
  count: number
}

export interface BaselineComparison {
  name: string
  roc_auc: number
  pr_auc: number
  brier_score: number
  log_loss: number
  ece: number
  top_decile_lift: number
  f1: number
}

export interface TrainingMetrics {
  roc_auc: number
  pr_auc: number
  brier_score: number
  log_loss: number
  ece: number
  top_decile_lift: number
  f1: number
  precision: number
  recall: number
  sample_size: number
  positive_rate: number
  split_type: 'stratified_cv' | 'time_ordered_holdout'
  best_l2: number
  reliability_bins: ReliabilityBin[]
  baselines: BaselineComparison[]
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
  extraColumns?: string[]
  dateColumn?: string
  enableInteractions?: boolean
  onProgress?: (pct: number, stage: string) => void
  signal?: AbortSignal
}

const EXCLUDED_MAPPING_FIELDS = new Set([
  'customerID',
  'churn_probability',
  'churn_label',
  'billing_issue',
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
  return {
    train: seededShuffle([
      ...positives.slice(positiveHoldout),
      ...negatives.slice(negativeHoldout),
    ]),
    holdout: seededShuffle([
      ...positives.slice(0, positiveHoldout),
      ...negatives.slice(0, negativeHoldout),
    ]),
  }
}

function sourceValue(
  row: Record<string, unknown>,
  mapping: ColumnMapping,
  feature: string,
): unknown {
  const sourceColumn = mapping[feature]
  if (sourceColumn && sourceColumn in row) return row[sourceColumn]
  return row[feature]
}

function numericRatio(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  feature: string,
): number {
  const values = rows
    .map((row) => sourceValue(row, mapping, feature))
    .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
  if (!values.length) return 0
  return values.filter((v) => Number.isFinite(Number(v))).length / values.length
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
    const rank = (index + 1 + end) / 2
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

function logLoss(labels: number[], probabilities: number[]): number {
  if (!labels.length) return 0
  const eps = 1e-12
  return (
    -labels.reduce((sum, y, i) => {
      const p = Math.min(1 - eps, Math.max(eps, probabilities[i]))
      return sum + (y * Math.log(p) + (1 - y) * Math.log(1 - p))
    }, 0) / labels.length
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
      mean_predicted: matched.reduce((s, x) => s + x.p, 0) / matched.length,
      actual_rate: matched.reduce((s, x) => s + x.label, 0) / matched.length,
      count: matched.length,
    })
  }
  return result
}

function computeEce(bins: ReliabilityBin[], total: number): number {
  if (!total) return 0
  return bins.reduce(
    (sum, b) => sum + (b.count / total) * Math.abs(b.mean_predicted - b.actual_rate),
    0,
  )
}

function f1AtThreshold(labels: number[], probs: number[], t = 0.5): number {
  let tp = 0
  let fp = 0
  let fn = 0
  for (let i = 0; i < labels.length; i += 1) {
    const pred = probs[i] >= t ? 1 : 0
    if (pred === 1 && labels[i] === 1) tp += 1
    else if (pred === 1 && labels[i] === 0) fp += 1
    else if (pred === 0 && labels[i] === 1) fn += 1
  }
  const prec = tp / Math.max(1, tp + fp)
  const rec = tp / Math.max(1, tp + fn)
  return (2 * prec * rec) / Math.max(1e-12, prec + rec)
}

function enrichRowWithInteractions(
  row: Record<string, unknown>,
  mapping: ColumnMapping,
  enabled: boolean,
): Record<string, unknown> {
  if (!enabled) return row
  const copy: Record<string, unknown> = { ...row }
  const tenure = Number(sourceValue(row, mapping, 'tenure'))
  const mrr = Number(sourceValue(row, mapping, 'MonthlyCharges'))
  if (Number.isFinite(tenure) && Number.isFinite(mrr)) {
    copy.revenue_per_tenure_month = mrr / Math.max(1, tenure)
    copy.is_early_tenure_3m = tenure <= 3 ? 1 : 0
  }
  return copy
}

function fitLogistic(
  X: number[][],
  y: Array<0 | 1>,
  l2: number,
  classBalancing: boolean,
  epochs = 260,
): { intercept: number; coefficients: number[] } {
  const numCols = X[0]?.length ?? 0
  const coefficients = new Array<number>(numCols).fill(0)
  let intercept = 0
  const posCount = y.filter((label) => label === 1).length
  const negCount = y.length - posCount
  const posWeight = classBalancing ? y.length / Math.max(posCount * 2, 1) : 1
  const negWeight = classBalancing ? y.length / Math.max(negCount * 2, 1) : 1

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const lr = 0.12 / (1 + epoch / 70)
    const grad = new Array<number>(numCols).fill(0)
    let intGrad = 0
    for (let r = 0; r < X.length; r += 1) {
      const row = X[r]
      let logit = intercept
      for (let c = 0; c < numCols; c += 1) logit += row[c] * coefficients[c]
      const err = sigmoid(logit) - y[r]
      const w = y[r] === 1 ? posWeight : negWeight
      intGrad += err * w
      for (let c = 0; c < numCols; c += 1) grad[c] += err * w * row[c]
    }
    intercept -= lr * (intGrad / Math.max(1, X.length))
    for (let c = 0; c < numCols; c += 1) {
      coefficients[c] -= lr * (grad[c] / Math.max(1, X.length) + l2 * coefficients[c])
    }
  }
  return { intercept, coefficients }
}

function evaluateBaseline(
  name: string,
  labels: number[],
  probs: number[],
): BaselineComparison {
  const bins = reliabilityBins(labels, probs, 5)
  return {
    name,
    roc_auc: rocAuc(labels, probs),
    pr_auc: averagePrecision(labels, probs),
    brier_score: brierScore(labels, probs),
    log_loss: logLoss(labels, probs),
    ece: computeEce(bins, labels.length),
    top_decile_lift: topDecileLift(labels, probs),
    f1: f1AtThreshold(labels, probs, 0.5),
  }
}

export async function trainCustomModel(
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping,
  labelColumn: string,
  options: TrainingOptions = {},
): Promise<TrainingResult> {
  const maxRows = options.maxRows ?? 25_000
  const topK = options.topKCategories ?? 12
  const enableInteractions = Boolean(options.enableInteractions)
  let trainingRows = rawRows
  let warning: string | undefined

  if (rawRows.length > maxRows) {
    trainingRows = seededShuffle(rawRows).slice(0, maxRows)
    warning = `Training capped at ${maxRows.toLocaleString()} rows to keep the browser responsive.`
  }

  options.onProgress?.(5, 'Preparing labeled rows')
  if (options.signal?.aborted) throw new Error('Training cancelled')

  const labeled = trainingRows
    .map((row) => ({
      row: enrichRowWithInteractions(row, mapping, enableInteractions),
      label: parseLabel(row[labelColumn]),
    }))
    .filter(
      (item): item is { row: Record<string, unknown>; label: 0 | 1 } =>
        item.label !== null,
    )

  if (labeled.length < 8) {
    throw new Error('Custom training needs at least 8 labeled rows.')
  }

  const posTotal = labeled.filter((x) => x.label === 1).length
  const negTotal = labeled.length - posTotal
  if (!warning && (labeled.length < 200 || Math.min(posTotal, negTotal) < 25)) {
    warning = `Small sample size (${labeled.length} rows, minority class ${Math.min(posTotal, negTotal)}). Collect 200+ rows for stable calibration.`
  }

  // Time-ordered split if dateColumn is mapped and valid
  let split: { train: typeof labeled; holdout: typeof labeled }
  let splitType: TrainingMetrics['split_type'] = 'stratified_cv'
  if (options.dateColumn) {
    const withTime = labeled.map((item) => ({
      item,
      ts: Date.parse(String(item.row[options.dateColumn!] ?? '')),
    }))
    if (withTime.every((x) => Number.isFinite(x.ts))) {
      withTime.sort((a, b) => a.ts - b.ts)
      const cut = Math.max(4, Math.floor(withTime.length * 0.8))
      const tr = withTime.slice(0, cut).map((x) => x.item)
      const ho = withTime.slice(cut).map((x) => x.item)
      const trClasses = new Set(tr.map((x) => x.label)).size
      const hoClasses = new Set(ho.map((x) => x.label)).size
      if (trClasses === 2 && hoClasses === 2) {
        split = { train: tr, holdout: ho }
        splitType = 'time_ordered_holdout'
      } else {
        split = stratifiedSplit(labeled, (item) => item.label)
      }
    } else {
      split = stratifiedSplit(labeled, (item) => item.label)
    }
  } else {
    split = stratifiedSplit(labeled, (item) => item.label)
  }

  // Combine core mapped features + up to 20 extra columns + optional interactions
  const coreFeatures = Object.keys(mapping).filter(
    (f) => !EXCLUDED_MAPPING_FIELDS.has(f) && f !== labelColumn && mapping[f],
  )
  const extraFeatures = (options.extraColumns ?? [])
    .filter(
      (col) =>
        col !== labelColumn &&
        col !== mapping.customerID &&
        !Object.values(mapping).includes(col),
    )
    .slice(0, 20)
  const interactionFeatures =
    enableInteractions &&
    mapping.tenure &&
    mapping.MonthlyCharges
      ? ['revenue_per_tenure_month', 'is_early_tenure_3m']
      : []

  const sourceFeatures = [
    ...new Set([...coreFeatures, ...extraFeatures, ...interactionFeatures]),
  ]
  if (!sourceFeatures.length) {
    throw new Error('Map at least one feature before custom training.')
  }

  const effectiveMapping: ColumnMapping = {
    ...mapping,
    ...Object.fromEntries(extraFeatures.map((c) => [c, c])),
  }

  options.onProgress?.(20, 'Encoding numeric and categorical signals')
  if (options.signal?.aborted) throw new Error('Training cancelled')

  const numericFeatures = sourceFeatures.filter(
    (feature) =>
      numericRatio(
        split.train.map((item) => item.row),
        effectiveMapping,
        feature,
      ) >= 0.8,
  )
  const categoricalFeatures = sourceFeatures.filter(
    (feature) => !numericFeatures.includes(feature),
  )

  const numeric: ModelWeights['numeric'] = {}
  for (const feature of numericFeatures) {
    const values = split.train
      .map((item) => Number(sourceValue(item.row, effectiveMapping, feature)))
      .filter(Number.isFinite)
    const mean = values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length)
    const variance =
      values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, values.length)
    numeric[feature] = { mean, scale: Math.sqrt(variance) || 1, default: mean }
  }

  const categorical: ModelWeights['categorical'] = {}
  for (const feature of categoricalFeatures) {
    const counts = new Map<string, number>()
    for (const item of split.train) {
      const value = sourceValue(item.row, effectiveMapping, feature)
      if (value === null || value === undefined || String(value).trim() === '') {
        continue
      }
      const cat = String(value)
      counts.set(cat, (counts.get(cat) ?? 0) + 1)
    }
    const categories = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, topK)
      .map(([cat]) => cat)
    const total = [...counts.values()].reduce((sum, v) => sum + v, 0)
    categorical[feature] = {
      categories,
      default: categories[0] ?? 'Other',
      reference_share: Object.fromEntries(
        categories.map((cat) => [cat, (counts.get(cat) ?? 0) / Math.max(total, 1)]),
      ),
    }
  }

  const featureNames: string[] = []
  for (const feature of numericFeatures) featureNames.push(`numeric__${feature}`)
  for (const feature of categoricalFeatures) {
    for (const cat of categorical[feature].categories) {
      featureNames.push(`categorical__${feature}_${cat}`)
    }
  }

  const transform = (row: Record<string, unknown>): number[] => {
    const vec: number[] = []
    for (const feature of numericFeatures) {
      const raw = sourceValue(row, effectiveMapping, feature)
      const val =
        raw !== null && raw !== undefined && Number.isFinite(Number(raw))
          ? Number(raw)
          : numeric[feature].default
      vec.push((val - numeric[feature].mean) / numeric[feature].scale)
    }
    for (const feature of categoricalFeatures) {
      const raw = sourceValue(row, effectiveMapping, feature)
      const selected =
        raw === null || raw === undefined || String(raw).trim() === ''
          ? categorical[feature].default
          : String(raw)
      for (const cat of categorical[feature].categories) {
        vec.push(selected === cat ? 1 : 0)
      }
    }
    return vec
  }

  const trainX = split.train.map((item) => transform(item.row))
  const trainY = split.train.map((item) => item.label)
  const holdoutX = split.holdout.map((item) => transform(item.row))
  const holdoutLabels: Array<0 | 1> = split.holdout.map((item) => item.label)

  // Tune L2 regularization strictly on training folds
  options.onProgress?.(45, 'Tuning regularization (L2)')
  if (options.signal?.aborted) throw new Error('Training cancelled')

  const l2Candidates = [0.001, 0.01, 0.05]
  let bestL2 = 0.005
  let bestCvAuc = -1
  if (split.train.length >= 25) {
    const folds = 3
    for (const l2 of l2Candidates) {
      const foldAucs: number[] = []
      for (let f = 0; f < folds; f += 1) {
        const vaX: number[][] = []
        const vaY: number[] = []
        const trX: number[][] = []
        const trY: Array<0 | 1> = []
        for (let i = 0; i < trainX.length; i += 1) {
          if (i % folds === f) {
            vaX.push(trainX[i])
            vaY.push(trainY[i])
          } else {
            trX.push(trainX[i])
            trY.push(trainY[i])
          }
        }
        if (new Set(trY).size < 2 || new Set(vaY).size < 2) continue
        const fitted = fitLogistic(trX, trY, l2, options.classBalancing !== false, 160)
        const probs = vaX.map((row) => {
          let z = fitted.intercept
          for (let c = 0; c < row.length; c += 1) z += row[c] * fitted.coefficients[c]
          return sigmoid(z)
        })
        foldAucs.push(rocAuc(vaY, probs))
      }
      const meanAuc = foldAucs.length
        ? foldAucs.reduce((s, a) => s + a, 0) / foldAucs.length
        : 0.5
      if (meanAuc > bestCvAuc) {
        bestCvAuc = meanAuc
        bestL2 = l2
      }
    }
  }

  options.onProgress?.(75, 'Fitting final custom model')
  if (options.signal?.aborted) throw new Error('Training cancelled')

  const finalFit = fitLogistic(
    trainX,
    trainY,
    bestL2,
    options.classBalancing !== false,
    300,
  )

  const holdoutProbabilities = holdoutX.map((row) => {
    let z = finalFit.intercept
    for (let c = 0; c < row.length; c += 1) z += row[c] * finalFit.coefficients[c]
    return sigmoid(z)
  })

  // Honest baseline comparisons
  const trainBaseRate =
    trainY.reduce<number>((sum, l) => sum + l, 0) / Math.max(1, trainY.length)
  const dummyProbs = holdoutLabels.map(() => trainBaseRate)

  // Simple rule baseline: shorter tenure -> higher heuristic risk
  const tenureValues = split.holdout.map((item) => {
    const val = Number(sourceValue(item.row, effectiveMapping, 'tenure'))
    return Number.isFinite(val) ? val : 12
  })
  const maxTenure = Math.max(1, ...tenureValues)
  const ruleProbs = tenureValues.map((t) => Math.max(0.05, 1 - t / maxTenure))

  const modelEval = evaluateBaseline(
    'Custom ChurnGuard Model',
    holdoutLabels,
    holdoutProbabilities,
  )
  const dummyEval = evaluateBaseline(
    'Dummy Base-Rate Baseline',
    holdoutLabels,
    dummyProbs,
  )
  const ruleEval = evaluateBaseline(
    'Simple Tenure Rule Baseline',
    holdoutLabels,
    ruleProbs,
  )

  const bins = reliabilityBins(holdoutLabels, holdoutProbabilities, 5)
  const preds = holdoutProbabilities.map((p) => (p >= 0.5 ? 1 : 0))
  const tp = preds.reduce<number>(
    (s, p, i) => s + (p === 1 && holdoutLabels[i] === 1 ? 1 : 0),
    0,
  )
  const fp = preds.reduce<number>(
    (s, p, i) => s + (p === 1 && holdoutLabels[i] === 0 ? 1 : 0),
    0,
  )
  const fn = preds.reduce<number>(
    (s, p, i) => s + (p === 0 && holdoutLabels[i] === 1 ? 1 : 0),
    0,
  )

  options.onProgress?.(100, 'Complete')

  const weights: ModelWeights = {
    model_type: 'logistic_regression',
    version: 'custom-v2',
    feature_names: featureNames,
    source_features: sourceFeatures,
    numeric_features: numericFeatures,
    categorical_features: categoricalFeatures,
    numeric,
    categorical,
    intercept: finalFit.intercept,
    coefficients: finalFit.coefficients,
    training_base_rate: trainBaseRate,
  }

  return {
    weights,
    metrics: {
      roc_auc: modelEval.roc_auc,
      pr_auc: modelEval.pr_auc,
      brier_score: modelEval.brier_score,
      log_loss: modelEval.log_loss,
      ece: modelEval.ece,
      top_decile_lift: modelEval.top_decile_lift,
      f1: modelEval.f1,
      precision: tp / Math.max(1, tp + fp),
      recall: tp / Math.max(1, tp + fn),
      sample_size: split.holdout.length,
      positive_rate:
        holdoutLabels.reduce<number>((sum, l) => sum + l, 0) /
        holdoutLabels.length,
      split_type: splitType,
      best_l2: bestL2,
      reliability_bins: bins,
      baselines: [dummyEval, ruleEval, modelEval],
    },
    warning,
  }
}
