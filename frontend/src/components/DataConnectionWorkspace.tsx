import {
  Database,
  Download,
  Globe2,
  Upload,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  autoMapColumns,
  parseRawData,
  type RawDataResult,
} from '../services/csvImport'
import {
  scoreCustomerRow,
  type ColumnMapping,
  type ModelWeights,
} from '../services/inferenceEngine'
import {
  trainCustomModel,
  type TrainingMetrics,
} from '../services/browserTrainer'
import {
  auditDataset,
  deduplicateRows,
  excludeColumns,
  imputeMissingNumerics,
} from '../services/dataAudit'
import type { WorkerResponse } from '../workers/mlWorker'
import type { ScoredCustomer } from '../services/retentionEngine'

export type IndustryLabel =
  | 'B2B SaaS'
  | 'Fintech'
  | 'E-commerce / Subscription'
  | 'Telecom'
  | 'Custom'

export interface DatasetApply {
  customers: ScoredCustomer[]
  sourceName: string
  rowCount: number
  industry: IndustryLabel
  mapping: ColumnMapping
  weights: ModelWeights
  modelName: string
  modelAuc: number
  coveragePct: number
  rawRows: Record<string, unknown>[]
}

interface Props {
  onClose: () => void
  onApply: (dataset: DatasetApply) => void
  onToast?: (message: string) => void
  expectedChurnRatePct?: number | null
  activeName?: string
  activeRows?: number
}

type ConnectionMethod = 'upload' | 'live' | 'bridge'
type ModelMode = 'base' | 'custom'

const MAPPING_FIELDS = [
  'customerID',
  'MonthlyCharges',
  'tenure',
  'Contract',
  'TechSupport',
  'PaymentMethod',
  'billing_issue',
  'churn_probability',
  'churn_label',
] as const

const INDUSTRIES: IndustryLabel[] = [
  'B2B SaaS',
  'Fintech',
  'E-commerce / Subscription',
  'Telecom',
  'Custom',
]

const SQL_QUERY = `SELECT
  account_id,
  mrr_usd,
  months_subscribed,
  billing_cycle,
  support_status,
  payment_method,
  churned_last_90d
FROM customers
WHERE updated_at >= CURRENT_DATE - INTERVAL '90 days';`

const PYTHON_BRIDGE = `import requests
import pandas as pd

url = "https://your-read-only-api.example.com/customers"
headers = {"Authorization": "Bearer YOUR_READ_ONLY_TOKEN"}
response = requests.get(url, headers=headers, timeout=30)
response.raise_for_status()
pd.DataFrame(response.json()).to_csv("churnguard_feed.csv", index=False)`

function sourceValue(
  row: Record<string, unknown>,
  mapping: ColumnMapping,
  field: string,
): unknown {
  const sourceColumn = mapping[field]
  return sourceColumn && sourceColumn in row ? row[sourceColumn] : row[field]
}

function toScoredCustomer(
  row: Record<string, unknown>,
  mapping: ColumnMapping,
  weights: ModelWeights,
  useExistingScore: boolean,
  index: number,
  expectedChurnRatePct?: number | null,
): ScoredCustomer {
  const score = scoreCustomerRow(row, mapping, weights, {
    useExistingScore,
    expectedChurnRatePct,
  })
  const rawId = sourceValue(row, mapping, 'customerID')
  const rawCharges = sourceValue(row, mapping, 'MonthlyCharges')
  const rawTenure = sourceValue(row, mapping, 'tenure')
  const rawContract = sourceValue(row, mapping, 'Contract')
  const rawSupport = sourceValue(row, mapping, 'TechSupport')
  const rawPayment = sourceValue(row, mapping, 'PaymentMethod')
  return {
    customerID: rawId === undefined || rawId === null
      ? `row-${index + 1}`
      : String(rawId),
    tenure: Number.isFinite(Number(rawTenure)) ? Number(rawTenure) : 0,
    MonthlyCharges:
      Number.isFinite(Number(rawCharges)) ? Number(rawCharges) : 0,
    Contract: rawContract ? String(rawContract) : 'Custom',
    InternetService: 'Universal',
    TechSupport: rawSupport ? String(rawSupport) : 'Unknown',
    PaymentMethod: rawPayment ? String(rawPayment) : 'Unknown',
    churn_probability: score.churn_probability,
    top_risk_reasons: score.top_risk_reasons,
    confidence_tier: score.confidence_tier,
    has_billing_issue: score.has_billing_issue,
  }
}

export function DataConnectionWorkspace({
  onClose,
  onApply,
  onToast,
  expectedChurnRatePct,
  activeName,
  activeRows,
}: Props) {
  const previousFocus = useRef<HTMLElement | null>(null)
  const workerRef = useRef<Worker | null>(null)
  const [method, setMethod] = useState<ConnectionMethod>('upload')
  const [step, setStep] = useState(1)
  const [rawData, setRawData] = useState<RawDataResult | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [industry, setIndustry] = useState<IndustryLabel>('B2B SaaS')
  const [baseWeights, setBaseWeights] = useState<ModelWeights | null>(null)
  const [customWeights, setCustomWeights] = useState<ModelWeights | null>(null)
  const [customMetrics, setCustomMetrics] =
    useState<TrainingMetrics | null>(null)
  const [modelMode, setModelMode] = useState<ModelMode>('base')
  const [useExistingScore, setUseExistingScore] = useState(false)
  const [endpoint, setEndpoint] = useState('')
  const [authHeader, setAuthHeader] = useState('')
  const [authMode, setAuthMode] = useState<'Bearer' | 'apikey'>('Bearer')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [training, setTraining] = useState(false)
  const [trainingProgress, setTrainingProgress] = useState(0)
  const [trainingStage, setTrainingStage] = useState('')
  const [trainingWarning, setTrainingWarning] = useState('')
  const [dateColumn, setDateColumn] = useState('')
  const [enableInteractions, setEnableInteractions] = useState(true)
  const [excludedExtra, setExcludedExtra] = useState<Record<string, boolean>>({})

  useEffect(() => {
    fetch('/data/model_weights.json')
      .then((response) => {
        if (!response.ok) throw new Error('Could not load model weights')
        return response.json() as Promise<ModelWeights>
      })
      .then(setBaseWeights)
      .catch((reason: Error) => setError(reason.message))
  }, [])

  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('keydown', close)
      previousFocus.current?.focus()
    }
  }, [onClose])

  const currentWeights =
    modelMode === 'custom' && customWeights ? customWeights : baseWeights
  const mappingFields = useMemo(() => {
    const modelFields = baseWeights?.source_features ?? []
    return [...new Set([...MAPPING_FIELDS, ...modelFields])]
  }, [baseWeights])

  const applyRawData = (result: RawDataResult) => {
    setRawData(result)
    setMapping(autoMapColumns(result.headers))
    setStep(2)
    setError('')
  }

  const handleFile = async (file: File) => {
    setBusy(true)
    setError('')
    try {
      const extension = file.name.toLowerCase().endsWith('.json')
        ? 'json'
        : 'csv'
      const parsed = parseRawData(await file.text(), file.name, extension)
      if (!parsed.result) throw new Error(parsed.errors[0]?.message ?? 'Invalid file')
      applyRawData(parsed.result)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const syncEndpoint = async () => {
    if (!endpoint.trim()) {
      setError('Enter a Supabase, Google Sheets CSV, or JSON REST URL.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const headers: Record<string, string> = {}
      if (authHeader.trim()) {
        headers[authMode === 'Bearer' ? 'Authorization' : 'apikey'] =
          authMode === 'Bearer'
            ? `Bearer ${authHeader.trim()}`
            : authHeader.trim()
      }
      const response = await fetch(endpoint.trim(), { headers })
      if (!response.ok) {
        throw new Error(`Endpoint returned ${response.status}`)
      }
      const text = await response.text()
      const format =
        endpoint.toLowerCase().includes('output=csv') ||
        endpoint.toLowerCase().endsWith('.csv')
          ? 'csv'
          : 'json'
      const parsed = parseRawData(text, 'Live HTTPS endpoint', format)
      if (!parsed.result) throw new Error(parsed.errors[0]?.message)
      applyRawData(parsed.result)
      onToast?.(`Synced ${parsed.result.rows.length} rows from endpoint`)
    } catch (reason) {
      const message = `${(reason as Error).message}. If the browser blocks this request, the endpoint needs CORS enabled or use the CSV/JSON bridge.`
      setError(message)
      onToast?.('HTTPS endpoint sync failed')
    } finally {
      setBusy(false)
    }
  }

  const loadStarter = async (path: string, name: string) => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(path)
      if (!response.ok) throw new Error(`Could not load ${name}`)
      const parsed = parseRawData(
        await response.text(),
        name,
        'csv',
      )
      if (!parsed.result) throw new Error(parsed.errors[0]?.message)
      applyRawData(parsed.result)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const audit = useMemo(() => {
    if (!rawData) return null
    return auditDataset(rawData.rows, rawData.headers, mapping)
  }, [rawData, mapping])

  const extraCandidates = useMemo(() => {
    if (!rawData) return []
    const mapped = new Set(Object.values(mapping).filter(Boolean))
    const leaked = new Set(audit?.leakageFlags.map((f) => f.column) ?? [])
    return rawData.headers
      .filter((h) => !mapped.has(h) && !leaked.has(h) && h !== dateColumn)
      .slice(0, 20)
  }, [rawData, mapping, audit, dateColumn])

  const preview = useMemo(() => {
    if (!rawData || !currentWeights) return []
    return rawData.rows.slice(0, 5).map((row, index) =>
      toScoredCustomer(
        row,
        mapping,
        currentWeights,
        useExistingScore,
        index,
        expectedChurnRatePct,
      ),
    )
  }, [rawData, mapping, currentWeights, useExistingScore, expectedChurnRatePct])

  const coverage = preview.length
    ? scoreCustomerRow(rawData?.rows[0] ?? {}, mapping, currentWeights!, {
        useExistingScore,
        expectedChurnRatePct,
      }).schema_coverage_pct
    : 0

  const cancelTraining = () => {
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    setTraining(false)
    setTrainingStage('Cancelled')
    onToast?.('Custom training cancelled')
  }

  const runCustomTraining = async () => {
    if (!rawData || !mapping.churn_label) {
      setError('Map a binary historical churn column first.')
      return
    }
    setTraining(true)
    setTrainingProgress(5)
    setTrainingStage('Starting trainer…')
    setError('')
    setTrainingWarning('')

    const extraColumns = extraCandidates.filter((col) => !excludedExtra[col])
    const trainOpts = {
      extraColumns,
      dateColumn: dateColumn || undefined,
      enableInteractions,
    }

    const applyResult = (result: Awaited<ReturnType<typeof trainCustomModel>>) => {
      setCustomWeights(result.weights)
      setCustomMetrics(result.metrics)
      setModelMode('custom')
      setTrainingWarning(result.warning ?? '')
      setTrainingProgress(100)
      setTrainingStage('Complete')
      onToast?.(`Custom model trained (${result.metrics.roc_auc.toFixed(3)} AUC)`)
    }

    try {
      const result = await new Promise<
        Awaited<ReturnType<typeof trainCustomModel>>
      >((resolve, reject) => {
        try {
          const worker = new Worker(
            new URL('../workers/mlWorker.ts', import.meta.url),
            { type: 'module' },
          )
          workerRef.current = worker
          worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
            const msg = event.data
            if (msg.type === 'progress') {
              setTrainingProgress(msg.pct)
              setTrainingStage(msg.stage)
            } else if (msg.type === 'done') {
              worker.terminate()
              workerRef.current = null
              resolve(msg.result)
            } else if (msg.type === 'error') {
              worker.terminate()
              workerRef.current = null
              reject(new Error(msg.message))
            }
          }
          worker.onerror = () => {
            worker.terminate()
            workerRef.current = null
            reject(new Error('__WORKER_FALLBACK__'))
          }
          worker.postMessage({
            type: 'train',
            rawRows: rawData.rows,
            mapping,
            labelColumn: mapping.churn_label,
            options: trainOpts,
          })
        } catch {
          reject(new Error('__WORKER_FALLBACK__'))
        }
      })
      applyResult(result)
    } catch (reason) {
      if ((reason as Error).message === '__WORKER_FALLBACK__') {
        try {
          const fallback = await trainCustomModel(
            rawData.rows,
            mapping,
            mapping.churn_label,
            {
              ...trainOpts,
              onProgress: (pct, stage) => {
                setTrainingProgress(pct)
                setTrainingStage(stage)
              },
            },
          )
          applyResult(fallback)
        } catch (err) {
          setError((err as Error).message)
        }
      } else {
        setError((reason as Error).message)
      }
    } finally {
      setTraining(false)
    }
  }

  const applyDataset = () => {
    if (!rawData || !currentWeights) return
    const customers = rawData.rows.map((row, index) =>
      toScoredCustomer(
        row,
        mapping,
        currentWeights,
        useExistingScore,
        index,
        expectedChurnRatePct,
      ),
    )
    onApply({
      customers,
      sourceName: rawData.sourceName,
      rowCount: rawData.rows.length,
      industry,
      mapping,
      weights: currentWeights,
      modelName:
        modelMode === 'custom' ? 'Custom Company Model' : 'Base Telco Model',
      modelAuc:
        modelMode === 'custom'
          ? customMetrics?.roc_auc ?? 0
          : 0.8351,
      coveragePct: coverage,
      rawRows: rawData.rows,
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Connect Data"
        className="max-h-[92vh] w-full max-w-6xl overflow-y-auto border border-[#09090B] bg-[#F7F7F5] shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#09090B] bg-[#F7F7F5] px-6 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#059669]">
              Universal Data Connection
            </p>
            <h2 className="mt-1 text-xl font-semibold">Connect Data</h2>
          </div>
          <div className="flex items-center gap-3">
            {rawData ? (
              <span className="hidden font-mono text-[10px] uppercase text-zinc-600 sm:inline">
                {rawData.sourceName} · {rawData.rows.length} rows
              </span>
            ) : activeName ? (
              <span className="hidden font-mono text-[10px] uppercase text-zinc-600 sm:inline">
                {activeName} · {activeRows ?? 0} rows
              </span>
            ) : null}
            <button onClick={onClose} aria-label="Close connection workspace" className="min-h-11 min-w-11">
              <XCircle className="mx-auto" size={22} />
            </button>
          </div>
        </header>

        <div className="grid grid-cols-3 border-b border-[#09090B]">
          {[1, 2, 3].map((item) => (
            <button
              key={item}
              onClick={() => item <= step && setStep(item)}
              className={`border-r border-[#09090B] px-4 py-3 text-left font-mono text-[10px] uppercase tracking-wider last:border-r-0 ${
                step === item ? 'bg-[#09090B] text-white' : ''
              }`}
            >
              0{item} / {item === 1 ? 'Connect' : item === 2 ? 'Map' : 'Preview'}
            </button>
          ))}
        </div>

        <div className="p-6">
          {step === 1 && (
            <div>
              <div className="grid gap-3 md:grid-cols-3">
                {([
                  ['upload', Upload, 'Upload Raw CSV / JSON'],
                  ['live', Globe2, 'Live HTTPS Endpoint'],
                  ['bridge', Database, 'Private Database Bridge'],
                ] as const).map(([id, Icon, label]) => (
                  <button
                    key={id}
                    onClick={() => setMethod(id)}
                    className={`border border-[#09090B] p-4 text-left ${
                      method === id ? 'bg-[#09090B] text-white' : 'bg-white'
                    }`}
                  >
                    <Icon size={18} />
                    <span className="mt-3 block text-sm font-semibold">{label}</span>
                  </button>
                ))}
              </div>

              {method === 'upload' && (
                <div className="mt-6">
                  <label
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault()
                      const file = event.dataTransfer.files?.[0]
                      if (file) void handleFile(file)
                    }}
                    className="block border border-dashed border-[#09090B] bg-white p-10 text-center"
                  >
                    <Upload className="mx-auto" size={24} />
                    <p className="mt-3 text-sm font-semibold">
                      Drop raw CSV / JSON here
                    </p>
                    <input
                      type="file"
                      accept=".csv,.json,text/csv,application/json"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) void handleFile(file)
                      }}
                      className="mt-4 w-full text-xs"
                    />
                  </label>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <button
                      onClick={() => void loadStarter('/data/sample_b2b_saas.csv', 'sample_b2b_saas.csv')}
                      className="flex items-center justify-between border border-[#09090B] bg-white p-4 text-sm"
                    >
                      B2B SaaS starter <Download size={15} />
                    </button>
                    <button
                      onClick={() => void loadStarter('/data/sample_fintech_subs.csv', 'sample_fintech_subs.csv')}
                      className="flex items-center justify-between border border-[#09090B] bg-white p-4 text-sm"
                    >
                      Fintech starter <Download size={15} />
                    </button>
                  </div>
                </div>
              )}

              {method === 'live' && (
                <div className="mt-6 border border-[#09090B] bg-white p-5">
                  <label className="block text-xs font-semibold">
                    HTTPS endpoint
                    <input
                      value={endpoint}
                      onChange={(event) => setEndpoint(event.target.value)}
                      placeholder="https://...supabase.co/rest/v1/customers"
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? 'connector-error' : undefined}
                      className="mt-2 w-full border border-zinc-300 p-3 text-sm"
                    />
                  </label>
                  <div className="mt-4 grid gap-3 md:grid-cols-[140px_1fr]">
                    <select
                      aria-label="Authentication header type"
                      value={authMode}
                      onChange={(event) =>
                        setAuthMode(event.target.value as 'Bearer' | 'apikey')
                      }
                      className="border border-zinc-300 p-3 text-sm"
                    >
                      <option>Bearer</option>
                      <option>apikey</option>
                    </select>
                    <input
                      aria-label="Optional read-only API key or Bearer token"
                      value={authHeader}
                      onChange={(event) => setAuthHeader(event.target.value)}
                      placeholder="Optional read-only API key / Bearer token (memory only)"
                      type="password"
                      className="border border-zinc-300 p-3 text-sm"
                    />
                  </div>
                  <button
                    onClick={() => void syncEndpoint()}
                    disabled={busy}
                    className="mt-4 min-h-11 bg-[#09090B] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? 'Syncing…' : 'Sync Now'}
                  </button>
                  <p className="mt-4 text-xs leading-5 text-zinc-600">
                    Credentials stay in memory only and are never written to
                    Firestore or localStorage. CORS must be enabled by the
                    endpoint.
                  </p>
                </div>
              )}

              {method === 'bridge' && (
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  <div className="border border-[#09090B] bg-white p-5">
                    <h3 className="font-semibold">Read-only SQL query</h3>
                    <textarea readOnly value={SQL_QUERY} className="mt-3 h-52 w-full border border-zinc-300 p-3 font-mono text-xs" />
                    <button
                      onClick={() => void navigator.clipboard.writeText(SQL_QUERY)}
                      className="mt-3 text-xs font-semibold underline"
                    >
                      Copy SQL
                    </button>
                  </div>
                  <div className="border border-[#09090B] bg-white p-5">
                    <h3 className="font-semibold">Python extraction bridge</h3>
                    <textarea readOnly value={PYTHON_BRIDGE} className="mt-3 h-52 w-full border border-zinc-300 p-3 font-mono text-xs" />
                    <button
                      onClick={() => void navigator.clipboard.writeText(PYTHON_BRIDGE)}
                      className="mt-3 text-xs font-semibold underline"
                    >
                      Copy Python
                    </button>
                  </div>
                  <p className="md:col-span-2 text-xs leading-5 text-slate-600">
                    Browsers cannot safely open raw PostgreSQL, MySQL,
                    Snowflake, or BigQuery TCP ports. Run this read-only
                    extraction in your secure environment, then upload the
                    CSV/JSON feed. Never place database passwords in browser
                    code.
                  </p>
                </div>
              )}
            </div>
          )}

          {step === 2 && rawData && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">Universal schema mapper</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Match your columns to ChurnGuard's model fields.
                  </p>
                </div>
                <select
                  aria-label="Business industry"
                  value={industry}
                  onChange={(event) =>
                    setIndustry(event.target.value as IndustryLabel)
                  }
                  className="border border-[#09090B] bg-white p-3 text-sm"
                >
                  {INDUSTRIES.map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
              </div>

              {audit && (
                <div className="mt-5 rounded-md border border-zinc-200 bg-white p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                        Data Quality &amp; Leakage Audit
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          audit.status === 'Ready'
                            ? 'bg-emerald-50 text-[#059669]'
                            : audit.status === 'Review Warnings'
                              ? 'bg-amber-50 text-[#B45309]'
                              : 'bg-rose-50 text-[#B91C1C]'
                        }`}
                      >
                        {audit.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {audit.duplicateIds > 0 && mapping.customerID && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = deduplicateRows(rawData.rows, mapping.customerID)
                            setRawData({ ...rawData, rows: cleaned })
                            onToast?.(`Removed ${rawData.rows.length - cleaned.length} duplicate IDs`)
                          }}
                          className="rounded border border-zinc-300 bg-[#F7F7F5] px-2 py-1 text-[11px] font-semibold"
                        >
                          Deduplicate IDs
                        </button>
                      )}
                      {audit.missingByColumn.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = imputeMissingNumerics(rawData.rows, rawData.headers)
                            setRawData({ ...rawData, rows: cleaned })
                            onToast?.('Imputed missing numeric cells (median)')
                          }}
                          className="rounded border border-zinc-300 bg-[#F7F7F5] px-2 py-1 text-[11px] font-semibold"
                        >
                          Impute Missing (Median)
                        </button>
                      )}
                      {audit.leakageFlags.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const cols = audit.leakageFlags.map((f) => f.column)
                            const cleaned = excludeColumns(rawData.rows, rawData.headers, cols)
                            setRawData({ ...rawData, rows: cleaned.rows, headers: cleaned.headers })
                            onToast?.(`Excluded ${cols.length} flagged leakage column(s)`)
                          }}
                          className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#B91C1C]"
                        >
                          Exclude Leakage Columns
                        </button>
                      )}
                    </div>
                  </div>
                  {audit.warnings.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-zinc-700">
                      {audit.warnings.map((w) => <li key={w}>{w}</li>)}
                    </ul>
                  )}
                  {audit.leakageFlags.map((flag) => (
                    <p key={flag.column} className="mt-1 font-mono text-[11px] text-[#B91C1C]">
                      Leakage risk: {flag.column} — {flag.reason}
                    </p>
                  ))}
                  {audit.recommendations.map((rec) => (
                    <p key={rec} className="mt-1.5 text-[11px] text-zinc-600">
                      {rec}
                    </p>
                  ))}
                </div>
              )}

              {!Object.keys(mapping).length && (
                <div className="mt-5 border border-[#09090B] bg-white p-4 text-sm">
                  No columns were auto-mapped. Choose a source column below.
                </div>
              )}
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {mappingFields.map((field) => (
                  <label key={field} className="border border-zinc-300 bg-white p-3 text-xs">
                    <span className="font-mono uppercase text-slate-500">{field}</span>
                    <select
                      value={mapping[field] ?? ''}
                      onChange={(event) =>
                        setMapping((current) => ({
                          ...current,
                          [field]: event.target.value,
                        }))
                      }
                      className="mt-2 w-full border border-zinc-300 p-2 text-sm"
                    >
                      <option value="">Not mapped</option>
                      {rawData.headers.map((header) => (
                        <option key={header} value={header}>{header}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              <div className="mt-5 space-y-3 border-t border-zinc-300 pt-5">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={useExistingScore}
                      onChange={(event) =>
                        setUseExistingScore(event.target.checked)
                      }
                    />
                    Use Existing Score Column
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={enableInteractions}
                      onChange={(event) =>
                        setEnableInteractions(event.target.checked)
                      }
                    />
                    Engineered ratios
                  </label>
                  <select
                    aria-label="Optional date column for time-ordered holdout"
                    value={dateColumn}
                    onChange={(event) => setDateColumn(event.target.value)}
                    className="border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Stratified split (no date column)</option>
                    {rawData.headers.map((h) => (
                      <option key={h} value={h}>
                        Time split by: {h}
                      </option>
                    ))}
                  </select>
                </div>

                {extraCandidates.length > 0 && (
                  <div className="rounded border border-zinc-200 bg-white p-3 text-xs">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                      Extra features included in custom training
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {extraCandidates.map((col) => (
                        <label
                          key={col}
                          className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-[#F7F7F5] px-2 py-1"
                        >
                          <input
                            type="checkbox"
                            checked={!excludedExtra[col]}
                            onChange={(e) =>
                              setExcludedExtra((prev) => ({
                                ...prev,
                                [col]: !e.target.checked,
                              }))
                            }
                          />
                          <span className="font-mono text-[11px]">{col}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => void runCustomTraining()}
                    disabled={training || !mapping.churn_label}
                    className="border border-[#09090B] bg-[#09090B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    {training ? `Training… ${trainingProgress}%` : 'Train Custom Model'}
                  </button>
                  {training && (
                    <button
                      type="button"
                      onClick={cancelTraining}
                      className="border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                    >
                      Cancel
                    </button>
                  )}
                  {customMetrics && (
                    <button
                      onClick={() => setModelMode('custom')}
                      className="bg-[#059669] px-4 py-2 text-sm font-semibold text-white"
                    >
                      Use Custom · {customMetrics.roc_auc.toFixed(3)} AUC
                    </button>
                  )}
                  <button
                    onClick={() => setModelMode('base')}
                    className="border border-[#09090B] px-4 py-2 text-sm"
                  >
                    Use Base Telco Model
                  </button>
                </div>

                {training && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden bg-zinc-200">
                      <div
                        className="h-full bg-[#059669] transition-all"
                        style={{ width: `${trainingProgress}%` }}
                      />
                    </div>
                    <p className="font-mono text-[11px] text-zinc-600">
                      {trainingStage}
                    </p>
                  </div>
                )}

                {customMetrics?.baselines && (
                  <div className="overflow-x-auto rounded border border-zinc-200 bg-white">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase text-zinc-600">
                        <tr>
                          <th className="px-3 py-2">Model ({customMetrics.split_type})</th>
                          <th>ROC-AUC</th>
                          <th>PR-AUC</th>
                          <th>Brier ↓</th>
                          <th>ECE ↓</th>
                          <th>Lift</th>
                          <th>F1</th>
                        </tr>
                      </thead>
                      <tbody>
                        {customMetrics.baselines.map((b) => (
                          <tr key={b.name} className="border-t border-zinc-100">
                            <td className="px-3 py-2 font-medium">{b.name}</td>
                            <td className="font-mono">{b.roc_auc.toFixed(3)}</td>
                            <td className="font-mono">{b.pr_auc.toFixed(3)}</td>
                            <td className="font-mono">{b.brier_score.toFixed(4)}</td>
                            <td className="font-mono">{b.ece.toFixed(4)}</td>
                            <td className="font-mono">{b.top_decile_lift.toFixed(2)}×</td>
                            <td className="font-mono">{b.f1.toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              {trainingWarning && (
                <p className="mt-3 text-xs text-amber-700">{trainingWarning}</p>
              )}
            </div>
          )}

          {step === 3 && rawData && !currentWeights && (
            <div className="space-y-3" aria-label="Loading model">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="h-14 animate-pulse border border-zinc-300 bg-zinc-100" />
              ))}
            </div>
          )}

          {step === 3 && rawData && currentWeights && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">Live mapped preview</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Five rows scored with {modelMode === 'custom'
                      ? 'your custom model'
                      : 'the base Telco model'}.
                  </p>
                </div>
                <span className="border border-[#09090B] bg-white px-3 py-2 font-mono text-xs">
                  {coverage}% schema coverage
                </span>
              </div>
              <div className="mt-5 overflow-x-auto border border-[#09090B]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#09090B] text-xs uppercase text-white">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th>Churn</th>
                      <th>Top risk reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((customer) => (
                      <tr key={customer.customerID} className="border-t border-zinc-300">
                        <td className="px-4 py-3">{customer.customerID}</td>
                        <td>{Math.round(customer.churn_probability * 100)}%</td>
                        <td>{customer.top_risk_reasons[0]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                onClick={applyDataset}
                className="mt-5 bg-[#059669] px-6 py-3 text-sm font-semibold text-white"
              >
                Apply Dataset
              </button>
            </div>
          )}

          {error && (
            <p id="connector-error" role="alert" className="mt-5 border border-red-300 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </p>
          )}

          {rawData && step < 3 && (
            <button
              onClick={() => setStep(3)}
              className="mt-5 bg-[#09090B] px-5 py-3 text-sm font-semibold text-white"
            >
              Continue to Preview
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
