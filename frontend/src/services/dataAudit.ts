import type { ColumnMapping } from './inferenceEngine'

export type AuditSeverity = 'Ready' | 'Review Warnings' | 'Action Needed'

export interface LeakageFlag {
  column: string
  reason: string
  univariateAuc?: number
}

export interface DataAuditReport {
  status: AuditSeverity
  rowCount: number
  columnCount: number
  duplicateIds: number
  missingByColumn: Array<{ column: string; missingPct: number }>
  constantColumns: string[]
  negativeRevenueCount: number
  extremeOutlierCount: number
  zeroTenureSharePct: number
  classBalance: { positives: number; negatives: number; positiveRatePct: number } | null
  leakageFlags: LeakageFlag[]
  hasBehavioralSignals: boolean
  behavioralColumnsFound: string[]
  warnings: string[]
  recommendations: string[]
}

const LEAKAGE_NAME_PATTERNS = [
  'churn_date',
  'cancel_date',
  'cancel_reason',
  'cancellation',
  'offboard',
  'exit_survey',
  'refund_amount',
  'terminated_at',
  'end_date',
  'closed_reason',
]

const BEHAVIORAL_PATTERNS = [
  'login',
  'active',
  'usage',
  'session',
  'seat',
  'ticket',
  'nps',
  'csat',
  'failed_payment',
  'dunning',
  'past_due',
]

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
}

function parseBinaryLabel(value: unknown): 0 | 1 | null {
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'number') {
    return value === 0 || value === 1 ? value : null
  }
  const normalized = String(value ?? '').trim().toLowerCase()
  if (['1', 'true', 'yes', 'y', 'churn', 'churned'].includes(normalized)) return 1
  if (['0', 'false', 'no', 'n', 'active', 'retained'].includes(normalized)) return 0
  return null
}

function computeRocAuc(labels: number[], values: number[]): number {
  const pairs = labels
    .map((label, i) => ({ label, value: values[i] }))
    .sort((a, b) => a.value - b.value)
  let posRank = 0
  let pos = 0
  let neg = 0
  let i = 0
  while (i < pairs.length) {
    let j = i + 1
    while (j < pairs.length && pairs[j].value === pairs[i].value) j += 1
    const rank = (i + 1 + j) / 2
    for (let k = i; k < j; k += 1) {
      if (pairs[k].label === 1) {
        posRank += rank
        pos += 1
      } else {
        neg += 1
      }
    }
    i = j
  }
  if (!pos || !neg) return 0.5
  const raw = (posRank - (pos * (pos + 1)) / 2) / (pos * neg)
  return Math.max(raw, 1 - raw)
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))
  return sorted[idx]
}

export function auditDataset(
  rows: Record<string, unknown>[],
  headers: string[],
  mapping: ColumnMapping,
): DataAuditReport {
  const rowCount = rows.length
  const columnCount = headers.length
  const warnings: string[] = []
  const recommendations: string[] = []

  // Duplicate IDs
  const idCol = mapping.customerID
  let duplicateIds = 0
  if (idCol) {
    const seen = new Set<string>()
    for (const row of rows) {
      const id = String(row[idCol] ?? '').trim()
      if (!id) continue
      if (seen.has(id)) duplicateIds += 1
      else seen.add(id)
    }
    if (duplicateIds > 0) {
      warnings.push(`${duplicateIds} duplicate customer ID(s) detected.`)
    }
  }

  // Missing % & constant columns
  const missingByColumn: Array<{ column: string; missingPct: number }> = []
  const constantColumns: string[] = []
  for (const col of headers) {
    let missing = 0
    const distinct = new Set<string>()
    for (const row of rows) {
      const v = row[col]
      if (v === null || v === undefined || String(v).trim() === '') {
        missing += 1
      } else {
        distinct.add(String(v))
      }
    }
    const missingPct = rowCount > 0 ? Math.round((missing / rowCount) * 1000) / 10 : 0
    if (missingPct > 0) {
      missingByColumn.push({ column: col, missingPct })
    }
    if (distinct.size <= 1 && rowCount > 1) {
      constantColumns.push(col)
    }
  }
  if (constantColumns.length > 0) {
    warnings.push(`${constantColumns.length} constant column(s) carry no signal.`)
  }

  // Revenue validity & outliers
  const revCol = mapping.MonthlyCharges
  let negativeRevenueCount = 0
  let extremeOutlierCount = 0
  if (revCol) {
    const values: number[] = []
    for (const row of rows) {
      const num = Number(row[revCol])
      if (Number.isFinite(num)) {
        if (num < 0) negativeRevenueCount += 1
        values.push(num)
      }
    }
    if (values.length >= 10) {
      const sorted = [...values].sort((a, b) => a - b)
      const q1 = percentile(sorted, 0.25)
      const q3 = percentile(sorted, 0.75)
      const iqr = q3 - q1
      const p995 = percentile(sorted, 0.995)
      const upper = Math.max(q3 + 5 * iqr, p995)
      extremeOutlierCount = values.filter((v) => v > upper).length
    }
    if (negativeRevenueCount > 0) {
      warnings.push(`${negativeRevenueCount} negative/invalid revenue row(s) found.`)
    }
    if (extremeOutlierCount > 0) {
      warnings.push(`${extremeOutlierCount} extreme revenue outlier(s) detected (> 5× IQR / p99.5).`)
    }
  }

  // Zero/immature tenure share
  const tenureCol = mapping.tenure
  let zeroTenureSharePct = 0
  if (tenureCol && rowCount > 0) {
    const zeroCount = rows.filter((row) => {
      const num = Number(row[tenureCol])
      return Number.isFinite(num) && num <= 0
    }).length
    zeroTenureSharePct = Math.round((zeroCount / rowCount) * 1000) / 10
  }

  // Class balance & leakage checks
  const labelCol = mapping.churn_label
  let classBalance: DataAuditReport['classBalance'] = null
  const leakageFlags: LeakageFlag[] = []
  const labelArray: number[] = []
  const labelValues: Array<0 | 1 | null> = []

  if (labelCol) {
    let positives = 0
    let negatives = 0
    for (const row of rows) {
      const parsed = parseBinaryLabel(row[labelCol])
      labelValues.push(parsed)
      if (parsed === 1) {
        positives += 1
        labelArray.push(1)
      } else if (parsed === 0) {
        negatives += 1
        labelArray.push(0)
      }
    }
    const total = positives + negatives
    if (total > 0) {
      classBalance = {
        positives,
        negatives,
        positiveRatePct: Math.round((positives / total) * 1000) / 10,
      }
      if (positives < 25 || negatives < 25) {
        warnings.push('Small minority class (< 25 rows); evaluation metrics may be noisy.')
      }
    }
  }

  for (const col of headers) {
    if (col === labelCol || col === idCol) continue
    const norm = normalizeName(col)
    const matchedPattern = LEAKAGE_NAME_PATTERNS.find((pattern) =>
      norm.includes(pattern),
    )
    if (matchedPattern) {
      leakageFlags.push({
        column: col,
        reason: `Name matches post-outcome pattern "${matchedPattern}"`,
      })
      continue
    }

    if (labelCol && labelArray.length >= 20) {
      // Exact target copy check
      let exactMatches = 0
      let comparable = 0
      const numericPairs: Array<{ y: number; x: number }> = []
      for (let i = 0; i < rows.length; i += 1) {
        const y = labelValues[i]
        if (y === null) continue
        const raw = rows[i][col]
        const asBin = parseBinaryLabel(raw)
        if (asBin !== null) {
          comparable += 1
          if (asBin === y) exactMatches += 1
        }
        const num = Number(raw)
        if (raw !== null && raw !== undefined && String(raw).trim() !== '' && Number.isFinite(num)) {
          numericPairs.push({ y, x: num })
        }
      }
      if (comparable >= 20 && exactMatches / comparable >= 0.99) {
        leakageFlags.push({
          column: col,
          reason: 'Near-exact copy of target label',
          univariateAuc: 1.0,
        })
        continue
      }
      if (numericPairs.length >= 20) {
        const auc = computeRocAuc(
          numericPairs.map((p) => p.y),
          numericPairs.map((p) => p.x),
        )
        if (auc > 0.96) {
          leakageFlags.push({
            column: col,
            reason: `Suspiciously high univariate ROC-AUC (${auc.toFixed(3)})`,
            univariateAuc: Math.round(auc * 1000) / 1000,
          })
        }
      }
    }
  }

  if (leakageFlags.length > 0) {
    warnings.push(`${leakageFlags.length} potential target-leakage column(s) flagged.`)
  }

  // Behavioral signal detection
  const behavioralColumnsFound = headers.filter((col) => {
    const norm = normalizeName(col)
    return BEHAVIORAL_PATTERNS.some((pattern) => norm.includes(pattern))
  })
  const hasBehavioralSignals = behavioralColumnsFound.length > 0
  if (!hasBehavioralSignals) {
    recommendations.push(
      'Only static billing columns detected. Adding usage, login, support ticket, or failed-payment signals typically drives larger accuracy gains than changing algorithms.',
    )
  }

  const status: AuditSeverity =
    leakageFlags.length > 0 || negativeRevenueCount > 0
      ? 'Action Needed'
      : warnings.length > 0
        ? 'Review Warnings'
        : 'Ready'

  return {
    status,
    rowCount,
    columnCount,
    duplicateIds,
    missingByColumn,
    constantColumns,
    negativeRevenueCount,
    extremeOutlierCount,
    zeroTenureSharePct,
    classBalance,
    leakageFlags,
    hasBehavioralSignals,
    behavioralColumnsFound,
    warnings,
    recommendations,
  }
}

export function deduplicateRows(
  rows: Record<string, unknown>[],
  idColumn: string,
): Record<string, unknown>[] {
  if (!idColumn) return rows
  const seen = new Set<string>()
  return rows.filter((row) => {
    const id = String(row[idColumn] ?? '').trim()
    if (!id) return true
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export function imputeMissingNumerics(
  rows: Record<string, unknown>[],
  headers: string[],
): Record<string, unknown>[] {
  const medians = new Map<string, number>()
  for (const col of headers) {
    const nums = rows
      .map((row) => {
        const v = row[col]
        if (v === null || v === undefined || String(v).trim() === '') return NaN
        return Number(v)
      })
      .filter(Number.isFinite)
    if (nums.length >= Math.max(3, Math.floor(rows.length * 0.5))) {
      nums.sort((a, b) => a - b)
      medians.set(col, percentile(nums, 0.5))
    }
  }
  return rows.map((row) => {
    const copy = { ...row }
    for (const [col, median] of medians.entries()) {
      const v = copy[col]
      if (v === null || v === undefined || String(v).trim() === '') {
        copy[col] = median
      }
    }
    return copy
  })
}

export function excludeColumns(
  rows: Record<string, unknown>[],
  headers: string[],
  columnsToRemove: string[],
): { rows: Record<string, unknown>[]; headers: string[] } {
  const removeSet = new Set(columnsToRemove)
  const nextHeaders = headers.filter((h) => !removeSet.has(h))
  const nextRows = rows.map((row) => {
    const next: Record<string, unknown> = {}
    for (const h of nextHeaders) next[h] = row[h]
    return next
  })
  return { rows: nextRows, headers: nextHeaders }
}
