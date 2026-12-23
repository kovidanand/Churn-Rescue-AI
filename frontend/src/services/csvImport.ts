import type { ColumnMapping } from './inferenceEngine'
import type { ScoredCustomer } from './retentionEngine'

export interface CsvImportResult {
  customers: ScoredCustomer[]
  sourceName: string
}

export interface CsvImportError {
  row: number
  message: string
}

export interface RawDataResult {
  rows: Record<string, unknown>[]
  headers: string[]
  sourceName: string
}

const REQUIRED_COLUMNS = [
  'customer_id',
  'monthly_charges',
  'tenure_months',
  'contract',
  'churn_probability',
  'top_risk_reasons',
] as const

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < csvText.length; index += 1) {
    const character = csvText[index]
    const next = csvText[index + 1]
    if (character === '"' && quoted && next === '"') {
      field += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      row.push(field)
      field = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && next === '\n') index += 1
      row.push(field)
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (quoted) throw new Error('Malformed CSV: unmatched quote')
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

function normalizeColumn(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

const COLUMN_ALIASES: Record<string, string[]> = {
  customerID: [
    'id',
    'user_id',
    'account_id',
    'customer_id',
    'customerid',
    'subscriber_id',
  ],
  MonthlyCharges: [
    'mrr',
    'mrr_usd',
    'monthly_spend',
    'monthly_charges',
    'monthlycharge',
    'plan_price',
    'amount',
    'billing_amount',
  ],
  tenure: [
    'tenure',
    'months_active',
    'account_age_months',
    'months_subscribed',
    'customer_tenure',
  ],
  Contract: [
    'plan',
    'tier',
    'billing_cycle',
    'contract',
    'subscription_plan',
    'pricing_tier',
  ],
  TechSupport: [
    'support',
    'tech_support',
    'customer_support',
    'support_tickets',
  ],
  PaymentMethod: [
    'payment_method',
    'payment',
    'method',
    'billing_method',
  ],
  churn_label: [
    'churn',
    'churned',
    'churned_last_90d',
    'status',
    'churn_status',
    'is_churned',
  ],
  churn_probability: [
    'churn_probability',
    'risk_score',
    'predicted_churn_probability',
  ],
}

export function autoMapColumns(headers: string[]): ColumnMapping {
  const normalized = new Map(
    headers.map((header) => [normalizeColumn(header), header]),
  )
  const mapping: ColumnMapping = {}
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    const alias = aliases.find((candidate) =>
      normalized.has(normalizeColumn(candidate)),
    )
    if (alias) {
      mapping[field] = normalized.get(normalizeColumn(alias)) ?? alias
    }
  }
  return mapping
}

export function parseRawData(
  text: string,
  sourceName: string,
  format: 'csv' | 'json',
): { result?: RawDataResult; errors: CsvImportError[] } {
  if (format === 'csv') {
    try {
      const parsed = parseCsvRows(text.replace(/^\uFEFF/, ''))
      if (!parsed.length) {
        return { errors: [{ row: 1, message: 'CSV is empty.' }] }
      }
      const headers = parsed[0].map((header) => header.trim())
      const rows = parsed.slice(1).map((values, rowIndex) => {
        if (values.length !== headers.length) {
          throw new Error(
            `Row ${rowIndex + 2}: expected ${headers.length} columns; found ${values.length}.`,
          )
        }
        return Object.fromEntries(
          headers.map((header, index) => [header, values[index].trim()]),
        )
      })
      return { result: { rows, headers, sourceName }, errors: [] }
    } catch (error) {
      return {
        errors: [{ row: 1, message: (error as Error).message }],
      }
    }
  }

  try {
    const parsed = JSON.parse(text) as unknown
    const candidate =
      Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            'data' in parsed &&
            Array.isArray(parsed.data)
          ? parsed.data
          : parsed &&
              typeof parsed === 'object' &&
              'rows' in parsed &&
              Array.isArray(parsed.rows)
            ? parsed.rows
            : parsed &&
                typeof parsed === 'object' &&
                'customers' in parsed &&
                Array.isArray(parsed.customers)
              ? parsed.customers
              : null
    if (!candidate) {
      throw new Error(
        'JSON must be an array or contain a data/rows/customers array.',
      )
    }
    const rows = candidate.filter(
      (row): row is Record<string, unknown> =>
        row !== null && typeof row === 'object' && !Array.isArray(row),
    )
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
    if (!rows.length) throw new Error('JSON contains no customer rows.')
    return { result: { rows, headers, sourceName }, errors: [] }
  } catch (error) {
    return {
      errors: [{ row: 1, message: (error as Error).message }],
    }
  }
}

function parseReasons(value: string): string[] {
  const reasons = value
    .split(/[|;]/)
    .map((reason) => reason.trim())
    .filter(Boolean)
  return reasons.length
    ? reasons
    : value
        .split(',')
        .map((reason) => reason.trim())
        .filter(Boolean)
}

export function parseCustomerCsv(
  csvText: string,
  sourceName: string,
): { result?: CsvImportResult; errors: CsvImportError[] } {
  const errors: CsvImportError[] = []
  let rows: string[][] = []
  try {
    rows = parseCsvRows(csvText.replace(/^\uFEFF/, ''))
  } catch (error) {
    return {
      errors: [{ row: 1, message: (error as Error).message }],
    }
  }

  if (!rows.length) {
    return { errors: [{ row: 1, message: 'CSV is empty.' }] }
  }

  const headers = rows[0].map((header) => header.trim())
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column))
  if (missing.length) {
    return {
      errors: [{
        row: 1,
        message: `Missing required columns: ${missing.join(', ')}`,
      }],
    }
  }

  const customers: ScoredCustomer[] = []
  const seenIds = new Set<string>()
  rows.slice(1).forEach((values, rowIndex) => {
    const rowNumber = rowIndex + 2
    if (values.length !== headers.length) {
      errors.push({
        row: rowNumber,
        message: `Expected ${headers.length} columns; found ${values.length}.`,
      })
      return
    }

    const record = Object.fromEntries(
      headers.map((header, index) => [header, values[index].trim()]),
    )
    const customerId = record.customer_id
    const monthlyCharges = Number(record.monthly_charges)
    const tenure = Number(record.tenure_months)
    const probability = Number(record.churn_probability)
    const contract = record.contract
    const reasons = parseReasons(record.top_risk_reasons)

    if (!customerId) {
      errors.push({ row: rowNumber, message: 'customer_id is required.' })
    } else if (seenIds.has(customerId)) {
      errors.push({
        row: rowNumber,
        message: `Duplicate customer_id "${customerId}".`,
      })
    } else {
      seenIds.add(customerId)
    }
    if (!Number.isFinite(monthlyCharges) || monthlyCharges <= 0) {
      errors.push({
        row: rowNumber,
        message: 'monthly_charges must be greater than 0.',
      })
    }
    if (!Number.isInteger(tenure) || tenure < 0) {
      errors.push({
        row: rowNumber,
        message: 'tenure_months must be a non-negative integer.',
      })
    }
    if (
      !Number.isFinite(probability) ||
      probability < 0 ||
      probability > 1
    ) {
      errors.push({
        row: rowNumber,
        message: 'churn_probability must be between 0 and 1.',
      })
    }
    if (!contract) {
      errors.push({ row: rowNumber, message: 'contract is required.' })
    }
    if (!reasons.length) {
      errors.push({
        row: rowNumber,
        message: 'top_risk_reasons must contain at least one reason.',
      })
    }

    if (
      customerId &&
      Number.isFinite(monthlyCharges) &&
      monthlyCharges > 0 &&
      Number.isInteger(tenure) &&
      tenure >= 0 &&
      Number.isFinite(probability) &&
      probability >= 0 &&
      probability <= 1 &&
      contract &&
      reasons.length
    ) {
      customers.push({
        customerID: customerId,
        tenure,
        MonthlyCharges: monthlyCharges,
        Contract: contract,
        InternetService: 'CSV Import',
        TechSupport: 'No',
        PaymentMethod: 'CSV Import',
        churn_probability: probability,
        top_risk_reasons: reasons,
      })
    }
  })

  if (errors.length) return { errors }
  if (!customers.length) {
    return { errors: [{ row: 1, message: 'CSV contains no customer rows.' }] }
  }
  return { result: { customers, sourceName }, errors: [] }
}

export const SAMPLE_CSV = [
  'customer_id,monthly_charges,tenure_months,contract,churn_probability,top_risk_reasons',
  'CUST-001,89.50,3,Month-to-month,0.92,"Month-to-month contract;No tech support"',
  'CUST-002,72.25,8,Month-to-month,0.78,"High monthly bill;Short tenure"',
].join('\n')
