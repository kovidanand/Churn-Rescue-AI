import {
  CheckCircle2,
  CircleAlert,
  Download,
  Mail,
  Search,
  TrendingUp,
  Upload,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useNavigate } from 'react-router-dom'
import {
  api,
  type CampaignRecord,
  type MetricsResponse,
  type RoiResponse,
} from './services/api'
import { BrandLogo } from './components/BrandLogo'
import { useAuth } from './context/AuthContext'
import {
  parseCustomerCsv,
  SAMPLE_CSV,
  type CsvImportError,
} from './services/csvImport'

type Tab = 'roi' | 'queue' | 'evaluation'

const tabs: Array<{ id: Tab; label: string }> = [
  { id: 'roi', label: 'Executive ROI' },
  { id: 'queue', label: 'Retention Queue' },
  { id: 'evaluation', label: 'Model Evaluation' },
]

const money = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)

function Kpi({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 inline-flex rounded-lg bg-blue-50 p-2 text-blue-700">
        <TrendingUp size={18} />
      </div>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950">{value}</p>
      <p className="mt-2 text-xs text-slate-400">{detail}</p>
    </article>
  )
}

function App() {
  const navigate = useNavigate()
  const auth = useAuth()
  const [tab, setTab] = useState<Tab>('roi')
  const [budget, setBudget] = useState(2000)
  const [threshold, setThreshold] = useState(0.5)
  const [roi, setRoi] = useState<RoiResponse | null>(null)
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null)
  const [history, setHistory] = useState<CampaignRecord[]>([])
  const [healthy, setHealthy] = useState<boolean | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [search, setSearch] = useState('')
  const [offerFilter, setOfferFilter] = useState('All')
  const [riskTier, setRiskTier] = useState('All')
  const [emailBody, setEmailBody] = useState('')
  const [guardrails, setGuardrails] = useState<{
    passed: boolean
    checks: Array<{ rule: string; passed: boolean; detail: string }>
  } | null>(null)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [roiLoading, setRoiLoading] = useState(true)
  const [metricsLoading, setMetricsLoading] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importErrors, setImportErrors] = useState<CsvImportError[]>([])
  const [datasetSource, setDatasetSource] = useState(
    api.getDatasetSource(),
  )
  const [datasetVersion, setDatasetVersion] = useState(0)

  useEffect(() => {
    api.health()
      .then(() => setHealthy(true))
      .catch(() => setHealthy(false))
  }, [])

  useEffect(() => {
    setRoiLoading(true)
    api.roiSimulation(budget, threshold)
      .then((data) => {
        setRoi(data)
        setSelectedId((current) => current || data.customers[0]?.customerID || '')
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setRoiLoading(false))
  }, [budget, threshold, datasetVersion])

  useEffect(() => {
    if (tab !== 'evaluation') return
    setMetricsLoading(true)
    Promise.all([api.metrics(), api.campaignHistory()])
      .then(([metricsData, historyData]) => {
        setMetrics(metricsData)
        setHistory(historyData)
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setMetricsLoading(false))
  }, [tab])

  const selected = roi?.customers.find(
    (customer) => customer.customerID === selectedId,
  )

  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase()
    return (roi?.customers ?? []).filter((customer) => {
      const matchesSearch =
        customer.customerID.toLowerCase().includes(query) ||
        customer.top_risk_reasons.some((reason) =>
          reason.toLowerCase().includes(query),
        )
      return (
        matchesSearch &&
        (offerFilter === 'All' || customer.offer_name === offerFilter) &&
        (riskTier === 'All' ||
          (riskTier === 'High Risk ≥ 70%' &&
            customer.churn_probability >= 0.7) ||
          (riskTier === 'Medium Risk' &&
            customer.churn_probability >= 0.35 &&
            customer.churn_probability < 0.7) ||
          (riskTier === 'Protected Margin' &&
            customer.offer_name === 'No Offer / Protect Margin'))
      )
    })
  }, [roi, search, offerFilter, riskTier])

  const segmentChartData = useMemo(() => {
    const rows: Array<{ name: string; saved: number; cost: number }> = []
    for (const customer of roi?.customers ?? []) {
      const name =
        customer.offer_name === 'Loyalty Discount 15% (3 mo)'
          ? 'Loyalty Discount 15%'
          : customer.offer_name
      const row = rows.find((item) => item.name === name)
      if (row) {
        row.saved += customer.expected_6m_saved_revenue
        row.cost += customer.offer_cost
      } else {
        rows.push({
          name,
          saved: customer.expected_6m_saved_revenue,
          cost: customer.offer_cost,
        })
      }
    }
    return rows
  }, [roi])

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2500)
  }

  const draftEmail = async () => {
    if (!selected) return
    setError('')
    try {
      const response = await api.draftOutreach(
        selected.customerID,
        budget,
        threshold,
      )
      setEmailBody(response.email_body)
      setGuardrails(response.guardrails)
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const recordCampaign = async (decision: 'approved' | 'dismissed') => {
    if (!selected) return
    try {
      await api.approveCampaign({
        customer_id: selected.customerID,
        decision,
        offer_name: selected.offer_name,
        email_body: emailBody,
        analyst_email: auth.user?.email ?? '',
      })
      showToast(
        decision === 'approved'
          ? 'Campaign approved and logged'
          : 'Campaign dismissed',
      )
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const handleCsvImport = async (file: File) => {
    setImportErrors([])
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setImportErrors([{ row: 1, message: 'Select a .csv file.' }])
      return
    }
    try {
      const parsed = parseCustomerCsv(await file.text(), file.name)
      if (!parsed.result) {
        setImportErrors(parsed.errors)
        return
      }
      api.setCustomerDataset(parsed.result.customers, parsed.result.sourceName)
      setDatasetSource(api.getDatasetSource())
      setSelectedId('')
      setDatasetVersion((version) => version + 1)
      setImportOpen(false)
      showToast(`${parsed.result.sourceName} imported`)
    } catch (reason) {
      setImportErrors([
        { row: 1, message: (reason as Error).message },
      ])
    }
  }

  const resetDataset = () => {
    api.resetCustomerDataset()
    setDatasetSource(api.getDatasetSource())
    setSelectedId('')
    setDatasetVersion((version) => version + 1)
    setImportErrors([])
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#09090B]">
      <header className="sticky top-0 z-20 border-b border-[#18181B] bg-[#F7F7F5]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between px-6 py-4">
          <button onClick={() => navigate('/')} aria-label="Return to landing page">
            <BrandLogo />
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-[#E4E4E7] bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-600 md:inline-flex">
              {datasetSource.isTelco
                ? `Telco · ${datasetSource.rows.toLocaleString()} rows`
                : `${datasetSource.name} · ${datasetSource.rows} rows`}
            </span>
            <button
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 border border-[#09090B] bg-white px-3 py-2 text-xs font-semibold transition hover:bg-[#09090B] hover:text-white"
            >
              <Upload size={14} /> Import CSV
            </button>
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${healthy ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
              <span className={`h-2 w-2 rounded-full ${healthy ? 'bg-emerald-500' : 'bg-red-500'}`} />
              Backend {healthy === null ? 'Checking' : healthy ? 'Healthy' : 'Offline'}
            </span>
            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
                {auth.user?.displayName?.charAt(0).toUpperCase() ?? auth.user?.email?.charAt(0).toUpperCase() ?? 'U'}
              </span>
              <span className="max-w-44 truncate text-xs text-slate-600">{auth.user?.email}</span>
              <button onClick={async () => { await auth.logout(); navigate('/signin') }} className="text-xs font-semibold text-slate-700 hover:text-slate-950">Sign Out</button>
            </div>
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1500px] gap-1 px-6">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`border-b-2 px-4 py-3 font-mono text-xs font-medium uppercase tracking-wider ${
                tab === item.id
                  ? 'border-[#059669] text-[#059669]'
                  : 'border-transparent text-slate-500'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/40 p-4">
          <section role="dialog" aria-modal="true" aria-label="Import CSV" className="w-full max-w-xl border border-[#09090B] bg-[#F7F7F5] p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#059669]">Workspace Data / CSV Import</p>
                <h2 className="mt-2 text-xl font-semibold">Import subscriber dataset</h2>
              </div>
              <button onClick={() => setImportOpen(false)} aria-label="Close import dialog" className="p-1 hover:bg-zinc-200"><XCircle size={20} /></button>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-600">
              Required columns: <span className="font-mono text-xs">customer_id, monthly_charges, tenure_months, contract, churn_probability, top_risk_reasons</span>.
            </p>
            <div className="mt-5 flex items-center justify-between border border-[#E4E4E7] bg-white p-4">
              <span className="text-sm font-medium">Need a starter file?</span>
              <a
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`}
                download="churnguard_sample.csv"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#059669] hover:underline"
              >
                <Download size={15} /> Download Sample CSV
              </a>
            </div>
            <label className="mt-5 block border border-dashed border-[#09090B] bg-white p-6 text-center text-sm font-medium">
              Choose .csv file
              <input type="file" accept=".csv,text/csv" onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void handleCsvImport(file)
              }} className="mt-3 block w-full text-xs" />
            </label>
            {importErrors.length > 0 && (
              <div className="mt-4 border border-red-300 bg-red-50 p-4">
                <p className="text-sm font-semibold text-red-700">Import validation failed</p>
                <ul className="mt-2 space-y-1 text-xs text-red-700">
                  {importErrors.slice(0, 8).map((error, index) => (
                    <li key={`${error.row}-${index}`}>Row {error.row}: {error.message}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-5 flex items-center justify-between border-t border-[#E4E4E7] pt-5">
              <span className="font-mono text-xs text-slate-500">
                Active: {datasetSource.isTelco ? 'Telco · 7,032 rows' : `${datasetSource.name} · ${datasetSource.rows} rows`}
              </span>
              {!datasetSource.isTelco && (
                <button onClick={resetDataset} className="text-xs font-semibold underline hover:text-[#059669]">
                  Reset to Telco Dataset (7,032 rows)
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      <main className="mx-auto max-w-[1500px] px-6 py-8">
        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <CircleAlert size={16} /> {error}
          </div>
        )}

        {tab === 'roi' && (
          <section>
            <h2 className="text-2xl font-semibold">Executive ROI Command Center</h2>
            <p className="mt-1 text-sm text-slate-500">
              Allocate retention spend where expected profit is highest.
            </p>
            {roiLoading ? (
              <div className="my-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => <div key={item} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}
              </div>
            ) : <div className="my-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <Kpi label="At-Risk Revenue ($/mo)" value={money(roi?.summary.at_risk_mrr ?? 0)} detail="Monthly recurring revenue at risk" />
              <Kpi label="Recommended Spend" value={money(roi?.summary.recommended_spend ?? 0)} detail="Budget allocated to selected offers" />
              <Kpi label="Projected Net Savings" value={money(roi?.summary.projected_net_savings ?? 0)} detail="Expected 6-month net value" />
              <Kpi label="Retention ROI" value={`${roi?.summary.roi_multiplier.toFixed(2) ?? '0.00'}x`} detail={`${roi?.summary.customers_targeted ?? 0} customers targeted`} />
            </div>}
            <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
              <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-semibold">Simulation Controls</h3>
                <label className="mt-6 block text-sm font-medium text-slate-700">
                  Monthly Retention Budget
                  <span className="float-right text-blue-700">{money(budget)}</span>
                </label>
                <input type="range" min="500" max="10000" step="250" value={budget} onChange={(event) => setBudget(Number(event.target.value))} className="mt-4 w-full accent-blue-600" />
                <label className="mt-8 block text-sm font-medium text-slate-700">
                  Churn Risk Threshold
                  <span className="float-right text-blue-700">{threshold.toFixed(2)}</span>
                </label>
                <input type="range" min="0.3" max="0.7" step="0.05" value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} className="mt-4 w-full accent-blue-600" />
              </aside>
              <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-semibold">Expected Saved Revenue vs. Offer Cost</h3>
                <div className="mt-5 h-[360px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={segmentChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="saved" name="Expected Saved Revenue" fill="#2563eb" />
                      <Bar dataKey="cost" name="Offer Cost" fill="#94a3b8" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>
          </section>
        )}

        {tab === 'queue' && (
          <section>
            <h2 className="text-2xl font-semibold">Customer Retention Queue</h2>
            <p className="mt-1 text-sm text-slate-500">Prioritize and personalize customer outreach.</p>
            <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
              <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap gap-3 border-b border-[#E4E4E7] p-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer or risk reason" className="w-full rounded-lg border border-slate-200 py-2 pl-10 pr-3 text-sm" />
                  </div>
                  <select value={offerFilter} onChange={(event) => setOfferFilter(event.target.value)} className="rounded-lg border border-slate-200 px-3 text-sm">
                    <option>All</option>
                    <option>Concierge Support</option>
                    <option>Loyalty Discount 15% (3 mo)</option>
                    <option>Onboarding Guide</option>
                    <option>No Offer / Protect Margin</option>
                  </select>
                  <select value={riskTier} onChange={(event) => setRiskTier(event.target.value)} className="rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm focus:border-[#09090B] focus:outline-none">
                    <option>All</option>
                    <option>High Risk ≥ 70%</option>
                    <option>Medium Risk</option>
                    <option>Protected Margin</option>
                  </select>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr><th className="px-4 py-3">Customer</th><th>Risk</th><th>Bill</th><th>Top Reason</th><th>Offer</th></tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.map((customer) => (
                        <tr key={customer.customerID} onClick={() => { setSelectedId(customer.customerID); setEmailBody(''); setGuardrails(null) }} className={`cursor-pointer border-t border-slate-100 hover:bg-blue-50 ${selectedId === customer.customerID ? 'bg-blue-50' : ''}`}>
                          <td className="px-4 py-3 font-medium">{customer.customerID}</td>
                          <td><span className={`rounded-full px-2 py-1 text-xs font-semibold ${customer.churn_probability >= 0.7 ? 'bg-red-100 text-red-700' : customer.churn_probability >= 0.35 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{Math.round(customer.churn_probability * 100)}%</span></td>
                          <td>{money(customer.MonthlyCharges)}</td>
                          <td className="max-w-44 truncate">{customer.top_risk_reasons[0]}</td>
                          <td className="max-w-44 truncate">{customer.offer_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                {selected ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div><p className="text-xs uppercase text-slate-400">Selected customer</p><h3 className="text-xl font-semibold">{selected.customerID}</h3></div>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs">{selected.offer_name}</span>
                    </div>
                    <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                      <Stat label="Tenure" value={`${selected.tenure} mo`} />
                      <Stat label="Contract" value={selected.Contract} />
                      <Stat label="Tech Support" value={selected.TechSupport} />
                      <Stat label="Offer Cost" value={money(selected.offer_cost)} />
                      <Stat label="6-mo Saved Revenue" value={money(selected.expected_6m_saved_revenue)} />
                      <Stat label="Net Expected Profit" value={money(selected.net_expected_profit)} />
                    </dl>
                    <button onClick={draftEmail} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white"><Mail size={17} />Draft AI Retention Email</button>
                    <textarea value={emailBody} onChange={(event) => setEmailBody(event.target.value)} placeholder="Drafted email will appear here..." className="mt-4 h-48 w-full rounded-lg border border-slate-200 p-3 text-sm" />
                    {guardrails && (
                      <div className="mt-4 rounded-lg border border-slate-200 p-3">
                        <p className="mb-2 text-sm font-semibold">Policy Guardrail Check</p>
                        {guardrails.checks.map((check) => (
                          <div key={check.rule} className="flex items-start gap-2 py-1 text-xs">
                            {check.passed ? <CheckCircle2 size={15} className="text-emerald-600" /> : <XCircle size={15} className="text-red-600" />}
                            <span><b>{check.rule}</b>: {check.detail}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-5 flex gap-3">
                      <button onClick={() => recordCampaign('approved')} disabled={!emailBody} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-medium text-white disabled:opacity-40"><CheckCircle2 size={17} />Approve & Log</button>
                      <button onClick={() => recordCampaign('dismissed')} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm"><XCircle size={17} />Dismiss</button>
                    </div>
                  </>
                ) : <p className="text-sm text-slate-500">Select a customer to begin.</p>}
              </article>
            </div>
          </section>
        )}

        {tab === 'evaluation' && (
          <section>
            <h2 className="text-2xl font-semibold">Model & Business Evaluation</h2>
            <p className="mt-1 text-sm text-slate-500">Model performance, feature drivers, and profit thresholds.</p>
            {metricsLoading ? <div className="mt-6 h-52 animate-pulse rounded-xl border border-slate-200 bg-slate-100" /> : <article className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1-Score</th><th>ROC-AUC</th></tr></thead>
                <tbody>
                  {metrics && Object.entries(metrics.models).map(([name, values]) => {
                    const label = name === 'majority_baseline' ? 'Baseline' : name === 'logistic_regression' ? 'Logistic Regression' : 'Random Forest'
                    const winner = metrics.best_model === name
                    return <tr key={name} className={`border-t ${winner ? 'bg-emerald-50' : ''}`}><td className="px-5 py-3 font-medium">{label}{winner && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">Winner</span>}</td><td>{values.accuracy.toFixed(3)}</td><td>{values.precision.toFixed(3)}</td><td>{values.recall.toFixed(3)}</td><td>{values.f1_score.toFixed(3)}</td><td>{values.roc_auc.toFixed(3)}</td></tr>
                  })}
                </tbody>
              </table>
            </article>}
            <div className="mt-6 grid gap-6 xl:grid-cols-2">
              <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="font-semibold">Top 8 Feature Importances</h3><div className="mt-5 h-[330px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={metrics?.top_feature_importances ?? []} layout="vertical" margin={{ left: 90 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" /><YAxis type="category" dataKey="feature" width={130} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="importance" fill="#2563eb" /></BarChart></ResponsiveContainer></div></article>
              <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="font-semibold">Threshold vs. Profit</h3><div className="mt-5 h-[330px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={metrics?.threshold_vs_profit ?? []}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="threshold" /><YAxis /><Tooltip /><Line type="monotone" dataKey="profit" stroke="#059669" strokeWidth={3} /></LineChart></ResponsiveContainer></div></article>
            </div>
            <article className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <h3 className="border-b border-slate-200 px-5 py-4 font-semibold">Approved Campaign History</h3>
              <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Customer</th><th>Decision</th><th>Offer</th><th>Timestamp</th></tr></thead><tbody>{history.map((record, index) => <tr key={`${record.customer_id}-${index}`} className="border-t"><td className="px-5 py-3 font-medium">{record.customer_id}</td><td>{record.decision}</td><td>{record.offer_name}</td><td>{new Date(record.timestamp).toLocaleString()}</td></tr>)}</tbody></table>
            </article>
          </section>
        )}
      </main>
      {toast && <div className="fixed bottom-6 right-6 rounded-lg bg-slate-950 px-4 py-3 text-sm text-white shadow-xl">{toast}</div>}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-slate-50 p-3"><dt className="text-slate-500">{label}</dt><dd className="font-semibold">{value}</dd></div>
}

export default App
