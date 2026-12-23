/**
 * RFC-4180 CSV serialization with spreadsheet formula-injection protection.
 * Prefixes string values starting with =, +, -, @, \t, or \r with a single quote
 * while preserving valid plain numbers as clean numeric values.
 */
export function safeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""'
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '""'
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false'
  }
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`
  }
  return `"${text.replaceAll('"', '""')}"`
}

export function buildSafeCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return ''
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  return [
    headers.map((header) => safeCsvCell(header)).join(','),
    ...rows.map((row) =>
      headers.map((header) => safeCsvCell(row[header])).join(','),
    ),
  ].join('\n')
}
