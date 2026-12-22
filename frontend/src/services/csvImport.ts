import type { ScoredCustomer } from './retentionEngine'

export interface CsvImportResult {
  customers: ScoredCustomer[]
  sourceName: string
}

export interface CsvImportError {
  row: number
  message: string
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

function parseReasons(value: string): string[] {
  const reasons = value
    .split(/[|;]/)
    .map((reason) => reason.trim())
    .filter(Boolean)
  return reasons.length ? reasons : value.split(',').map((reason) => reason.trim()).filter(Boolean)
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

    if (!customerId) errors.push({ row: rowNumber, message: 'customer_id is required.' })
    else if (seenIds.has(customerId)) errors.push({ row: rowNumber, message: `Duplicate customer_id "${customerId}".` })
    else seenIds.add(customerId)

    if (!Number.isFinite(monthlyCharges) || monthlyCharges <= 0) {
      errors.push({ row: rowNumber, message: 'monthly_charges must be a number greater than 0.' })
    }
    if (!Number.isInteger(tenure) || tenure < 0) {
      errors.push({ row: rowNumber, message: 'tenure_months must be a non-negative integer.' })
    }
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      errors.push({ row: rowNumber, message: 'churn_probability must be between 0 and 1.' })
    }
    if (!contract) errors.push({ row: rowNumber, message: 'contract is required.' })
    if (!reasons.length) {
      errors.push({ row: rowNumber, message: 'top_risk_reasons must contain at least one reason.' })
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
  'CUST-003,55.00,18,One year,0.61,"Annual contract renewal"',
  'CUST-004,105.80,5,Month-to-month,0.84,"High monthly bill;No tech support"',
  'CUST-005,44.90,10,Month-to-month,0.48,"Short tenure;Month-to-month contract"',
  'CUST-006,68.00,24,Two year,0.29,"Two-year contract"',
  'CUST-007,91.20,2,Month-to-month,0.88,"Short tenure;High monthly bill"',
  'CUST-008,39.50,14,One year,0.42,"Recent service issue"',
  'CUST-009,79.75,7,Month-to-month,0.73,"No tech support;High monthly bill"',
  'CUST-010,49.00,36,Two year,0.18,"Long-term customer"',
].join('\n')
