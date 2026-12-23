import {
  CheckCircle2,
  CircleAlert,
  Download,
  FileText,
  Mail,
  Menu,
  Search,
  SlidersHorizontal,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
  type CampaignOutcome,
  type CampaignRecord,
  type MetricsResponse,
  type PolicySettings,
  type RoiResponse,
} from './services/api'
import { BrandLogo } from './components/BrandLogo'
import { useAuth } from './context/authUtils'
import {
  DataConnectionWorkspace,
  type DatasetApply,
} from './components/DataConnectionWorkspace'
import {
  CommandPalette,
  type CommandAction,
} from './components/CommandPalette'
import {
  DatasetSwitcher,
  type DatasetChoice,
} from './components/DatasetSwitcher'
import { HelpPopover } from './components/HelpPopover'
import { PolicySettingsDrawer } from './components/PolicySettingsDrawer'
import { RiskWhatIfPanel } from './components/RiskWhatIfPanel'
import { ExecutiveBriefModal } from './components/ExecutiveBriefModal'
import {
  DEFAULT_POLICY_SETTINGS,
  discountOfferName,
} from './services/policySettings'
import {
  scoreCustomerRow,
  type ModelWeights,
} from './services/inferenceEngine'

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
      <p className="text-sm font-medium text-zinc-600">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-950">{value}</p>
      <p className="mt-2 text-xs text-zinc-600">{detail}</p>
    </article>
  )
}

function App() {
  const navigate = useNavigate()
  const auth = useAuth()
  const [tab, setTab] = useState<Tab>('roi')
  const [budget, setBudget] = useState(2000)
  const [threshold, setThreshold] = useState(0.5)
  const [holdoutPct, setHoldoutPct] = useState(0)
  const [policy, setPolicy] = useState<PolicySettings>(DEFAULT_POLICY_SETTINGS)
  const [baseWeights, setBaseWeights] = useState<ModelWeights | null>(null)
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
  const [loadedRoiKey, setLoadedRoiKey] = useState('')
  const [loadedMetricsKey, setLoadedMetricsKey] = useState('')
  const [connectOpen, setConnectOpen] = useState(false)
  const [policyOpen, setPolicyOpen] = useState(false)
  const [briefOpen, setBriefOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [datasetSource, setDatasetSource] = useState(
    api.getDatasetSource(),
  )
  const [datasetVersion, setDatasetVersion] = useState(0)
  const toastTimer = useRef<number | null>(null)
  const mobileMenuButton = useRef<HTMLButtonElement>(null)

  const policyKey = `${policy.maxDiscountPct}:${policy.discountDurationMonths}:${policy.conciergeCost}:${policy.grossMarginPct}:${policy.assumedSaveRates.concierge}:${policy.assumedSaveRates.discount}:${policy.assumedSaveRates.onboarding}:${policy.blockRefundPromises}:${policy.bannedPhrases}`
  const currentRoiKey = `${budget}:${threshold}:${holdoutPct}:${datasetVersion}:${policyKey}`
  const roiLoading = loadedRoiKey !== currentRoiKey
  const currentMetricsKey = `${auth.user?.uid ?? 'anon'}:${datasetVersion}`
  const metricsLoading = tab === 'evaluation' && loadedMetricsKey !== currentMetricsKey

  useEffect(() => {
    if (!mobileNavOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false)
        mobileMenuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [mobileNavOpen])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen(true)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  useEffect(() => {
    api.health()
      .then(() => setHealthy(true))
      .catch(() => setHealthy(false))
    api.getBaseWeights().then((weights) => setBaseWeights(weights))
  }, [])

  useEffect(() => {
    let cancelled = false
    api.getPolicySettings(auth.user?.uid).then((loaded) => {
      if (!cancelled) setPolicy(loaded)
    })
    api.campaignHistory(auth.user?.uid).then((records) => {
      if (!cancelled) setHistory(records)
    })
    return () => {
      cancelled = true
    }
  }, [auth.user?.uid])

  useEffect(() => {
    let cancelled = false
    api.roiSimulation(budget, threshold, policy, holdoutPct)
      .then((data) => {
        if (cancelled) return
        setRoi(data)
        setSelectedId((current) => current || data.customers[0]?.customerID || '')
      })
      .catch((reason: Error) => {
        if (!cancelled) setError(reason.message)
      })
      .finally(() => {
        if (!cancelled) setLoadedRoiKey(currentRoiKey)
      })
    return () => {
      cancelled = true
    }
  }, [budget, threshold, holdoutPct, datasetVersion, policy, currentRoiKey])

  useEffect(() => {
    if (tab !== 'evaluation') return
    let cancelled = false
    Promise.all([
      api.metrics(),
      api.campaignHistory(auth.user?.uid),
    ])
      .then(([metricsData, historyData]) => {
        if (cancelled) return
        setMetrics(metricsData)
        setHistory(historyData)
      })
      .catch((reason: Error) => {
        if (!cancelled) setError(reason.message)
      })
      .finally(() => {
        if (!cancelled) setLoadedMetricsKey(currentMetricsKey)
      })
    return () => {
      cancelled = true
    }
  }, [tab, auth.user?.uid, currentMetricsKey])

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

  const observedStats = useMemo(() => {
    const resolved = history.filter(
      (record) => record.outcome === 'retained' || record.outcome === 'churned',
    )
    const offeredResolved = resolved.filter(
      (record) => (record.cohort_group ?? 'offered') === 'offered',
    )
    const holdoutResolved = resolved.filter(
      (record) => record.cohort_group === 'holdout',
    )
    const offeredRetained = offeredResolved.filter(
      (record) => record.outcome === 'retained',
    ).length
    const holdoutRetained = holdoutResolved.filter(
      (record) => record.outcome === 'retained',
    ).length
    const customerMap = new Map(
      (roi?.customers ?? []).map((customer) => [customer.customerID, customer]),
    )
    const retainedValue = offeredResolved
      .filter((record) => record.outcome === 'retained')
      .reduce((sum, record) => {
        const customer = customerMap.get(record.customer_id)
        const mrr = customer?.MonthlyCharges ?? 0
        return sum + 6 * mrr * (policy.grossMarginPct / 100)
      }, 0)
    const totalSpend = offeredResolved.reduce((sum, record) => {
      const customer = customerMap.get(record.customer_id)
      return sum + (customer?.offer_cost ?? 0)
    }, 0)
    return {
      resolvedCount: resolved.length,
      offeredCount: offeredResolved.length,
      holdoutCount: holdoutResolved.length,
      offeredRate:
        offeredResolved.length > 0
          ? offeredRetained / offeredResolved.length
          : 0,
      holdoutRate:
        holdoutResolved.length > 0
          ? holdoutRetained / holdoutResolved.length
          : 0,
      retainedValue,
      costPerSaved: offeredRetained > 0 ? totalSpend / offeredRetained : 0,
    }
  }, [history, roi, policy.grossMarginPct])

  const observedStatusLine =
    observedStats.resolvedCount < 5
      ? 'Showing projected estimates—log at least 5 campaign outcomes to track observed lift.'
      : `Observed save rate: ${Math.round(observedStats.offeredRate * 100)}% Offered (n=${observedStats.offeredCount}) vs. ${Math.round(observedStats.holdoutRate * 100)}% Holdout (n=${observedStats.holdoutCount}).`

  const segmentChartData = useMemo(() => {
    const rows: Array<{ name: string; saved: number; cost: number }> = []
    for (const customer of roi?.customers ?? []) {
      const name = customer.offer_name.startsWith('Loyalty Discount')
        ? `Loyalty ${policy.maxDiscountPct}%`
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
  }, [roi, policy.maxDiscountPct])

  const showToast = (message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2800)
  }

  const downloadCsv = (name: string, rows: Array<Record<string, unknown>>) => {
    if (!rows.length) {
      showToast('Nothing to export')
      return
    }
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]
    const escape = (value: unknown) =>
      `"${String(value ?? '').replaceAll('"', '""')}"`
    const csv = [
      headers.map(escape).join(','),
      ...rows.map((row) =>
        headers.map((header) => escape(row[header])).join(','),
      ),
    ].join('\n')
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.click()
    URL.revokeObjectURL(url)
    showToast(`${name} exported`)
  }

  const exportQueue = () =>
    downloadCsv(
      'churnguard-retention-queue.csv',
      filteredCustomers.map((customer) => ({
        customer_id: customer.customerID,
        cohort_group: customer.cohort_group,
        churn_probability: customer.churn_probability,
        monthly_revenue: customer.MonthlyCharges,
        offer_name: customer.offer_name,
        expected_6m_saved_revenue:
          customer.expected_6m_saved_revenue,
      })),
    )

  const exportHistory = () =>
    downloadCsv(
      'churnguard-campaign-history.csv',
      history.map((record) => ({
        customer_id: record.customer_id,
        decision: record.decision,
        offer_name: record.offer_name,
        cohort_group: record.cohort_group ?? 'offered',
        outcome: record.outcome ?? 'pending',
        outcome_updated_at: record.outcome_updated_at ?? '',
        timestamp: record.timestamp,
      })),
    )

  const switchDataset = async (choice: DatasetChoice) => {
    if (choice === 'connect') {
      setConnectOpen(true)
      return
    }
    if (choice === 'telco') {
      resetDataset()
      showToast('Telco dataset selected')
      return
    }
    const path =
      choice === 'saas'
        ? '/data/sample_b2b_saas.csv'
        : '/data/sample_fintech_subs.csv'
    const response = await fetch(path)
    const text = await response.text()
    const lines = text.trim().split('\n')
    const headers = lines[0].split(',')
    const rows = lines.slice(1).map((line) =>
      Object.fromEntries(
        line.split(',').map((value, index) => [headers[index], value]),
      ),
    )
    const mapping =
      choice === 'saas'
        ? {
            customerID: 'account_id',
            MonthlyCharges: 'mrr_usd',
            tenure: 'months_subscribed',
            Contract: 'billing_cycle',
            TechSupport: 'tech_support',
            PaymentMethod: 'payment_method',
          }
        : {
            customerID: 'customer_id',
            MonthlyCharges: 'monthly_spend',
            tenure: 'account_age_months',
            Contract: 'plan_tier',
            TechSupport: 'support_status',
            PaymentMethod: 'payment_type',
          }
    const weights = (await fetch('/data/model_weights.json').then(
      (response) => response.json(),
    )) as ModelWeights
    const customers = rows.map((row) => {
      const score = scoreCustomerRow(row, mapping, weights)
      return {
        customerID: String(row[mapping.customerID]),
        tenure: Number(row[mapping.tenure]),
        MonthlyCharges: Number(row[mapping.MonthlyCharges]),
        Contract: String(row[mapping.Contract]),
        InternetService: 'Universal',
        TechSupport: String(row[mapping.TechSupport]),
        PaymentMethod: String(row[mapping.PaymentMethod]),
        churn_probability: score.churn_probability,
        top_risk_reasons: score.top_risk_reasons,
      }
    })
    api.setCustomerDataset(customers, choice === 'saas' ? 'B2B SaaS' : 'Fintech', {
      industry: choice === 'saas' ? 'B2B SaaS' : 'Fintech',
      coveragePct: 80,
      modelName: 'Base Telco Model',
      modelAuc: 0.8351,
    })
    setDatasetSource(api.getDatasetSource())
    setDatasetVersion((version) => version + 1)
    showToast(`${choice === 'saas' ? 'B2B SaaS' : 'Fintech'} dataset selected`)
  }

  const runCommand = (action: CommandAction) => {
    if (action === 'roi' || action === 'queue' || action === 'evaluation') {
      setTab(action)
    } else if (action === 'connect') {
      setConnectOpen(true)
    } else if (action === 'policy-settings') {
      setPolicyOpen(true)
    } else if (action === 'executive-brief') {
      setBriefOpen(true)
    } else if (action === 'telco' || action === 'saas' || action === 'fintech') {
      void switchDataset(action)
    } else if (action === 'high-risk') {
      setTab('queue')
      setRiskTier('High Risk ≥ 70%')
    } else if (action === 'export-queue') {
      exportQueue()
    } else if (action === 'export-history') {
      exportHistory()
    } else if (action === 'sign-out') {
      void auth.logout().then(() => navigate('/signin'))
    }
  }

  const draftEmail = async () => {
    if (!selected) return
    setError('')
    try {
      const response = await api.draftOutreach(
        selected.customerID,
        budget,
        threshold,
        policy,
        holdoutPct,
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
      const result = await api.approveCampaign({
        customer_id: selected.customerID,
        decision,
        offer_name: selected.offer_name,
        email_body: emailBody,
        analyst_email: auth.user?.email ?? '',
        cohort_group: selected.cohort_group,
        outcome: 'pending',
      }, auth.user?.uid)
      setHistory((current) => [result.campaign, ...current])
      showToast(
        decision === 'approved'
          ? 'Campaign approved and logged'
          : 'Campaign dismissed',
      )
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const handleSavePolicy = async (next: PolicySettings) => {
    const saved = await api.savePolicySettings(next, auth.user?.uid)
    setPolicy(saved)
    showToast('Policy settings saved')
  }

  const handleOutcomeChange = async (
    record: CampaignRecord,
    outcome: CampaignOutcome,
  ) => {
    const updated = await api.updateCampaignOutcome(
      record,
      outcome,
      auth.user?.uid,
    )
    setHistory((current) =>
      current.map((item) =>
        (record.id && item.id === record.id) ||
        (item.customer_id === record.customer_id &&
          item.timestamp === record.timestamp)
          ? updated
          : item,
      ),
    )
    showToast(`Outcome marked ${outcome}`)
  }

  const handleDatasetApply = async (dataset: DatasetApply) => {
    api.setCustomerDataset(dataset.customers, dataset.sourceName, {
      industry: dataset.industry,
      coveragePct: dataset.coveragePct,
      modelName: dataset.modelName,
      modelAuc: dataset.modelAuc,
      rawRows: dataset.rawRows,
      mapping: dataset.mapping,
      weights: dataset.weights,
    })
    setDatasetSource(api.getDatasetSource())
    setSelectedId('')
    setDatasetVersion((version) => version + 1)
    setConnectOpen(false)
    showToast(`${dataset.sourceName} connected`)

    if (auth.user?.uid) {
      try {
        const sourceId = dataset.sourceName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
        await api.saveSourceMetadata(auth.user.uid, sourceId || 'source', {
          source_name: dataset.sourceName,
          industry: dataset.industry,
          row_count: dataset.rowCount,
          mapping_config: dataset.mapping,
          model_summary: {
            name: dataset.modelName,
            auc: dataset.modelAuc,
          },
          updated_at: '',
        })
      } catch {
        setError('Dataset connected, but source metadata could not be saved.')
      }
    }
  }

  const resetDataset = () => {
    api.resetCustomerDataset()
    setDatasetSource(api.getDatasetSource())
    setSelectedId('')
    setDatasetVersion((version) => version + 1)
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#09090B]">
      <a
        href="#main-content"
        className="sr-only z-[80] bg-white p-3 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-20 border-b border-[#18181B] bg-[#F7F7F5]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-2 px-3 py-3 sm:px-4 md:gap-3 md:px-6">
          <button onClick={() => navigate('/')} aria-label="Return to landing page" className="shrink-0">
            <BrandLogo />
          </button>
          <div className="flex min-w-0 items-center gap-2 md:gap-3">
            <button
              ref={mobileMenuButton}
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="min-h-11 min-w-11 shrink-0 border border-[#09090B] bg-white md:hidden"
            >
              <Menu className="mx-auto" size={18} aria-hidden="true" />
            </button>
            <button
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="hidden min-h-11 items-center gap-2 border border-[#09090B] bg-white px-3 text-xs font-semibold md:inline-flex"
            >
              <Search size={15} aria-hidden="true" /> <span className="hidden lg:inline">Commands</span>
              <kbd className="font-mono text-[10px] text-zinc-600">⌘K</kbd>
            </button>
            <button
              onClick={() => setPolicyOpen(true)}
              aria-label="Open Policy Settings"
              className="hidden min-h-11 items-center gap-1.5 border border-[#09090B] bg-white px-3 text-xs font-semibold md:inline-flex"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span className="hidden lg:inline">Policy</span>
            </button>
            <button
              onClick={() => setBriefOpen(true)}
              aria-label="Open Executive Brief"
              className="hidden min-h-11 items-center gap-1.5 border border-[#09090B] bg-white px-3 text-xs font-semibold md:inline-flex"
            >
              <FileText size={14} aria-hidden="true" />
              <span className="hidden lg:inline">Brief</span>
            </button>
            <DatasetSwitcher
              activeName={datasetSource.name}
              activeRows={datasetSource.rows}
              onChoose={(choice) => void switchDataset(choice)}
            />
            <span className="hidden rounded-full border border-[#E4E4E7] bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-700 xl:inline-flex">
              {datasetSource.modelName} · {datasetSource.modelAuc.toFixed(4)} AUC
            </span>
            <span className="hidden rounded-full border border-[#E4E4E7] bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-700 xl:inline-flex">
              {datasetSource.coveragePct}% schema coverage
            </span>
            <span className="hidden xl:inline-flex">
              <HelpPopover label="Schema Coverage" text="The share of model influence explained by columns present in your connected dataset." />
            </span>
            {!datasetSource.isTelco && (
              <button
                onClick={resetDataset}
                className="hidden text-xs font-semibold underline md:inline"
              >
                Base Telco
              </button>
            )}
            <span className={`hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium sm:inline-flex ${healthy ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
              <span className={`h-2 w-2 rounded-full ${healthy ? 'bg-emerald-500' : 'bg-red-500'}`} aria-hidden="true" />
              Backend {healthy === null ? 'Checking' : healthy ? 'Healthy' : 'Offline'}
            </span>
            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 lg:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
                {auth.user?.displayName?.charAt(0).toUpperCase() ?? auth.user?.email?.charAt(0).toUpperCase() ?? 'U'}
              </span>
              <span className="max-w-40 truncate text-xs text-zinc-700">{auth.user?.email}</span>
              <button onClick={async () => { await auth.logout(); navigate('/signin') }} className="text-xs font-semibold text-zinc-800 hover:text-slate-950">Sign Out</button>
            </div>
          </div>
        </div>
        <nav aria-label="Workspace tabs" className="mx-auto hidden max-w-[1500px] gap-1 px-6 md:flex">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
              className={`border-b-2 px-4 py-3 font-mono text-xs font-medium uppercase tracking-wider ${
                tab === item.id
                  ? 'border-[#059669] text-[#059669]'
                  : 'border-transparent text-zinc-600 hover:text-[#09090B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {mobileNavOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          className="fixed inset-0 z-50 bg-[#09090B]/50"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setMobileNavOpen(false)
          }}
        >
          <nav className="ml-auto h-full w-[min(88vw,360px)] border-l border-[#09090B] bg-[#F7F7F5] p-5">
            <div className="flex items-center justify-between border-b border-[#09090B] pb-4">
              <BrandLogo />
              <button
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="min-h-11 min-w-11"
              >
                <XCircle size={22} />
              </button>
            </div>
            <div className="mt-5 space-y-2">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setTab(item.id)
                    setMobileNavOpen(false)
                  }}
                  aria-current={tab === item.id ? 'page' : undefined}
                  className="min-h-11 w-full border border-[#09090B] px-4 text-left text-sm font-semibold"
                >
                  {item.label}
                </button>
              ))}
              <button
                onClick={() => {
                  setPolicyOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full border border-[#09090B] px-4 text-left text-sm font-semibold"
              >
                Policy Settings
              </button>
              <button
                onClick={() => {
                  setBriefOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full border border-[#09090B] px-4 text-left text-sm font-semibold"
              >
                Executive Brief
              </button>
              <button
                onClick={() => {
                  setConnectOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full border border-[#09090B] px-4 text-left text-sm font-semibold"
              >
                Connect Data
              </button>
              <button
                onClick={() => {
                  void auth.logout().then(() => navigate('/signin'))
                }}
                className="min-h-11 w-full border border-[#09090B] px-4 text-left text-sm"
              >
                Sign out
              </button>
            </div>
          </nav>
        </div>
      )}

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onAction={runCommand}
      />

      {connectOpen && (
        <DataConnectionWorkspace
          onClose={() => setConnectOpen(false)}
          onApply={(dataset) => void handleDatasetApply(dataset)}
          onToast={showToast}
          activeName={datasetSource.name}
          activeRows={datasetSource.rows}
        />
      )}

      <PolicySettingsDrawer
        open={policyOpen}
        settings={policy}
        onSave={handleSavePolicy}
        onClose={() => setPolicyOpen(false)}
      />

      <ExecutiveBriefModal
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        roi={roi}
        budget={budget}
        threshold={threshold}
        policy={policy}
        dataset={datasetSource}
        observedStatusLine={observedStatusLine}
      />

      <main id="main-content" className="mx-auto max-w-[1500px] px-4 py-6 md:px-6 md:py-8">
        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <CircleAlert size={16} /> {error}
          </div>
        )}

        {tab === 'roi' && (
          <section>
            <h2 className="text-2xl font-semibold">Executive ROI Command Center</h2>
            <div className="inline-flex items-center">
              <span className="text-sm text-zinc-600">Net Revenue Retained</span>
              <HelpPopover label="Net Revenue Retained" text="Expected six-month revenue saved after the cost of the offer." />
            </div>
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
              <Kpi label="Projected Net Savings" value={money(roi?.summary.projected_net_savings ?? 0)} detail={policy.grossMarginPct < 100 ? `6-mo gross profit (${policy.grossMarginPct}% margin)` : 'Expected 6-month net value'} />
              <Kpi label="Retention ROI" value={`${roi?.summary.roi_multiplier.toFixed(2) ?? '0.00'}x`} detail={`${roi?.summary.customers_targeted ?? 0} targeted · ${roi?.summary.holdout_count ?? 0} holdout`} />
            </div>}
            <div className="mb-6 border border-[#09090B] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#059669]">
                  Observed vs. Projected Results
                </span>
                <span className="text-xs text-zinc-700">{observedStatusLine}</span>
              </div>
              {observedStats.resolvedCount >= 5 && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Offered Save Rate" value={`${Math.round(observedStats.offeredRate * 100)}% (n=${observedStats.offeredCount})`} />
                  <Stat label="Holdout Save Rate" value={`${Math.round(observedStats.holdoutRate * 100)}% (n=${observedStats.holdoutCount})`} />
                  <Stat label="Observed Retained" value={money(observedStats.retainedValue)} />
                  <Stat label="Cost / Saved Acct" value={money(observedStats.costPerSaved)} />
                </div>
              )}
            </div>
            <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
              <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="font-semibold">Simulation Controls</h3>
                <label htmlFor="roi-budget" className="mt-6 block text-sm font-medium text-zinc-800">
                  Monthly Retention Budget
                  <span className="float-right font-mono tabular-nums text-emerald-700">{money(budget)}</span>
                </label>
                <input id="roi-budget" type="range" min="500" max="10000" step="250" value={budget} onChange={(event) => setBudget(Number(event.target.value))} className="mt-4 w-full accent-[#059669]" />
                <div className="mt-8 flex items-center justify-between gap-2">
                  <label htmlFor="roi-threshold" className="inline-flex items-center text-sm font-medium text-zinc-800">
                    Churn Risk Threshold
                    <HelpPopover label="Risk Threshold" text="The minimum churn probability that qualifies a customer for a retention offer." />
                  </label>
                  <span className="font-mono text-sm tabular-nums text-emerald-700">{threshold.toFixed(2)}</span>
                </div>
                <input id="roi-threshold" type="range" min="0.3" max="0.7" step="0.05" value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} className="mt-2 w-full accent-[#059669]" />
                <div className="mt-8">
                  <p className="text-sm font-medium text-zinc-800">Holdout Group %</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[0, 10, 20].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setHoldoutPct(pct)}
                        className={`min-h-10 border font-mono text-xs font-semibold ${
                          holdoutPct === pct
                            ? 'border-[#09090B] bg-[#09090B] text-white'
                            : 'border-zinc-300 bg-white text-zinc-700'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-zinc-600">
                    Holds back a deterministic slice of eligible accounts as a control group.
                  </p>
                </div>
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
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="absolute left-3 top-2.5 text-zinc-600" size={18} aria-hidden="true" />
                    <input aria-label="Search customers or risk reasons" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer or risk reason" className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-3 text-sm" />
                  </div>
                  <select aria-label="Filter by offer" value={offerFilter} onChange={(event) => setOfferFilter(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option>All</option>
                    <option>Concierge Support</option>
                    <option>{discountOfferName(policy)}</option>
                    <option>Onboarding Guide</option>
                    <option>No Offer / Protect Margin</option>
                  </select>
                  <select aria-label="Holdout group percentage" value={holdoutPct} onChange={(event) => setHoldoutPct(Number(event.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono">
                    <option value={0}>Holdout 0%</option>
                    <option value={10}>Holdout 10%</option>
                    <option value={20}>Holdout 20%</option>
                  </select>
                  <select aria-label="Filter by risk tier" value={riskTier} onChange={(event) => setRiskTier(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#09090B] focus:outline-none">
                    <option>All</option>
                    <option>High Risk ≥ 70%</option>
                    <option>Medium Risk</option>
                    <option>Protected Margin</option>
                  </select>
                  <button
                    onClick={exportQueue}
                    className="min-h-11 border border-[#09090B] px-3 text-sm font-semibold"
                  >
                    <Download size={15} className="mr-2 inline" /> Export Queue CSV
                  </button>
                </div>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr><th className="px-4 py-3">Customer</th><th>Risk</th><th>Bill</th><th>Top Reason</th><th>Offer</th></tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.map((customer) => (
                        <tr key={customer.customerID} onClick={() => { setSelectedId(customer.customerID); setEmailBody(''); setGuardrails(null) }} className={`cursor-pointer border-t border-slate-100 hover:bg-blue-50 ${selectedId === customer.customerID ? 'bg-blue-50' : ''}`}>
                          <td className="px-4 py-3 font-medium">{customer.customerID}</td>
                          <td><span className={`rounded-full px-2 py-1 text-xs font-semibold ${customer.churn_probability >= 0.7 ? 'bg-red-100 text-red-700' : customer.churn_probability >= 0.35 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{Math.round(customer.churn_probability * 100)}%</span></td>
                          <td className="font-mono tabular-nums">{money(customer.MonthlyCharges)}</td>
                          <td className="max-w-44 truncate">{customer.top_risk_reasons[0]}</td>
                          <td className="max-w-44 truncate">
                            {customer.cohort_group === 'holdout' && customer.eligible ? (
                              <span className="border border-zinc-400 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-700">
                                Holdout Control
                              </span>
                            ) : (
                              customer.offer_name
                            )}
                          </td>
                        </tr>
                      ))}
                      {!filteredCustomers.length && (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-sm text-zinc-600">
                            No customers match these filters.
                            <button
                              onClick={() => { setSearch(''); setOfferFilter('All'); setRiskTier('All') }}
                              className="ml-3 min-h-11 border border-[#09090B] px-4 font-semibold text-[#09090B]"
                            >
                              Clear Filters
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-3 p-4 md:hidden">
                  {filteredCustomers.map((customer) => (
                    <article key={customer.customerID} className="border border-[#09090B] bg-white p-4">
                      <div className="flex items-center justify-between">
                        <strong>{customer.customerID}</strong>
                        <span className="font-mono text-sm">{Math.round(customer.churn_probability * 100)}%</span>
                      </div>
                      <p className="mt-2 text-sm text-zinc-600">{money(customer.MonthlyCharges)} monthly revenue</p>
                      <p className="mt-1 text-xs text-zinc-600">{customer.offer_name}</p>
                      <button
                        onClick={() => {
                          setSelectedId(customer.customerID)
                          setEmailBody('')
                          setGuardrails(null)
                        }}
                        className="mt-3 min-h-11 w-full border border-[#09090B] text-sm font-semibold"
                      >
                        Open email drafter
                      </button>
                    </article>
                  ))}
                  {!filteredCustomers.length && (
                    <div className="border border-[#09090B] p-5 text-sm text-zinc-600">
                      No customers match these filters.
                      <button onClick={() => { setSearch(''); setOfferFilter('All'); setRiskTier('All') }} className="mt-3 block min-h-11 border border-[#09090B] px-4 font-semibold">
                        Clear Filters
                      </button>
                    </div>
                  )}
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
                      <Stat label="6-mo Saved Value" value={money(selected.expected_6m_saved_revenue)} />
                      <Stat label="Net Expected Profit" value={money(selected.net_expected_profit)} />
                    </dl>
                    {selected.cohort_group === 'holdout' && selected.eligible && (
                      <p className="mt-3 border border-zinc-400 bg-zinc-100 px-3 py-2 font-mono text-xs text-zinc-800">
                        Holdout Control (No Offer) — excluded from projected spend for fair lift testing.
                      </p>
                    )}
                    <RiskWhatIfPanel
                      key={selected.customerID}
                      customer={selected}
                      weights={api.getActiveScoringContext().weights ?? baseWeights}
                      mapping={api.getActiveScoringContext().mapping}
                      rawRow={api.getActiveScoringContext().rawRowFor(selected.customerID)}
                      grossMarginPct={policy.grossMarginPct}
                      onToast={showToast}
                    />
                    <button onClick={draftEmail} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white"><Mail size={17} />Draft AI Retention Email</button>
                    <textarea aria-label="Drafted retention email" value={emailBody} onChange={(event) => setEmailBody(event.target.value)} placeholder="Drafted email will appear here..." className="mt-4 h-48 w-full rounded-lg border border-slate-200 p-3 text-sm" />
                    {emailBody && (
                      <button
                        onClick={async () => {
                          await navigator.clipboard.writeText(emailBody)
                          showToast('Email copied')
                        }}
                        className="mt-3 min-h-11 border border-[#09090B] px-4 text-sm font-semibold"
                      >
                        Copy Email
                      </button>
                    )}
                    {guardrails && (
                      <div className="mt-4 rounded-lg border border-slate-200 p-3">
                        <p className="mb-2 inline-flex items-center text-sm font-semibold">
                          Policy Guardrail Check
                          <HelpPopover label="Policy Guardrails" text="Automated checks ensuring drafted outreach respects discount caps and never promises unauthorized refunds." />
                        </p>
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
            <p className="mt-1 inline-flex items-center text-sm text-slate-500">
              Model performance, feature drivers, and profit thresholds.
              <HelpPopover label="ROC-AUC" text="A score from 0 to 1 showing how well the model ranks churn risk." />
            </p>
            {metricsLoading ? <div className="mt-6 h-52 animate-pulse rounded-xl border border-slate-200 bg-slate-100" /> : <article className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-zinc-600"><tr><th className="px-5 py-3">Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1-Score</th><th>ROC-AUC</th></tr></thead>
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 className="font-semibold">Approved Campaign History</h3>
                  <p className="mt-1 text-xs text-zinc-600">{observedStatusLine}</p>
                </div>
                <button onClick={exportHistory} className="min-h-11 border border-[#09090B] px-4 text-sm font-semibold">
                  <Download size={15} className="mr-2 inline" /> Export History CSV
                </button>
              </div>
              {history.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-zinc-600">
                      <tr>
                        <th className="px-5 py-3">Customer</th>
                        <th>Cohort</th>
                        <th>Decision</th>
                        <th>Offer</th>
                        <th>Outcome</th>
                        <th>Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((record, index) => (
                        <tr key={`${record.id ?? record.customer_id}-${index}`} className="border-t">
                          <td className="px-5 py-3 font-medium font-mono">{record.customer_id}</td>
                          <td>
                            <span className="border border-zinc-300 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-700">
                              {record.cohort_group ?? 'offered'}
                            </span>
                          </td>
                          <td>{record.decision}</td>
                          <td>{record.offer_name}</td>
                          <td>
                            <div className="inline-flex gap-1 py-1">
                              {(['pending', 'retained', 'churned'] as const).map((status) => (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() => void handleOutcomeChange(record, status)}
                                  className={`px-2 py-1 font-mono text-[10px] uppercase border ${
                                    (record.outcome ?? 'pending') === status
                                      ? status === 'retained'
                                        ? 'border-[#059669] bg-[#059669] text-white'
                                        : status === 'churned'
                                          ? 'border-[#BE123C] bg-[#BE123C] text-white'
                                          : 'border-[#09090B] bg-[#09090B] text-white'
                                      : 'border-zinc-300 bg-white text-zinc-700'
                                  }`}
                                >
                                  {status}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="text-xs text-zinc-600">{new Date(record.timestamp).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-sm text-zinc-600">No campaign decisions have been logged yet.</div>
              )}
            </article>
          </section>
        )}
      </main>
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-[70] border border-[#09090B] bg-[#09090B] px-4 py-3 font-mono text-xs text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-slate-50 p-3"><dt className="text-slate-500">{label}</dt><dd className="font-semibold">{value}</dd></div>
}

export default App
