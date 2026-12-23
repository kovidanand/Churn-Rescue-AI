import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Database,
  Download,
  FileText,
  Keyboard,
  LogOut,
  Mail,
  Menu,
  Search,
  Shield,
  SlidersHorizontal,
  X,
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
import { AppFooter } from './components/AppFooter'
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
import { LegalTrustModal, type LegalTab } from './components/LegalTrustModal'
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal'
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

function detectIsMac(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)
}

function Kpi({
  label,
  value,
  detail,
  accent = false,
  help,
}: {
  label: string
  value: string
  detail: string
  accent?: boolean
  help?: string
}) {
  return (
    <article
      className={`rounded-lg border border-zinc-200 bg-white p-4 ${
        accent ? 'border-l-4 border-l-[#059669]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-600">
          {label}
        </p>
        {help && <HelpPopover label={label} text={help} />}
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#09090B] lg:text-3xl">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-zinc-600">{detail}</p>
    </article>
  )
}

function App() {
  const navigate = useNavigate()
  const auth = useAuth()
  const [isMac] = useState(detectIsMac)
  const [tab, setTab] = useState<Tab>('roi')
  const [budget, setBudget] = useState(2000)
  const [threshold, setThreshold] = useState(0.5)
  const [holdoutPct, setHoldoutPct] = useState(0)
  const [policy, setPolicy] = useState<PolicySettings>(DEFAULT_POLICY_SETTINGS)
  const [baseWeights, setBaseWeights] = useState<ModelWeights | null>(null)
  const [roi, setRoi] = useState<RoiResponse | null>(null)
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null)
  const [history, setHistory] = useState<CampaignRecord[]>([])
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
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [legalOpen, setLegalOpen] = useState(false)
  const [legalTab, setLegalTab] = useState<LegalTab>('security')
  const [accountOpen, setAccountOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    const key = auth.user?.uid
      ? `churnguard_onboarding_dismissed_${auth.user.uid}`
      : 'churnguard_onboarding_dismissed'
    return localStorage.getItem(key) === '1'
  })
  const [datasetSource, setDatasetSource] = useState(api.getDatasetSource())
  const [datasetVersion, setDatasetVersion] = useState(0)

  const toastTimer = useRef<number | null>(null)
  const mobileMenuButton = useRef<HTMLButtonElement>(null)
  const accountRef = useRef<HTMLDivElement>(null)
  const accountTrigger = useRef<HTMLButtonElement>(null)
  const historyRef = useRef<HTMLElement>(null)

  const policyKey = `${policy.maxDiscountPct}:${policy.discountDurationMonths}:${policy.conciergeCost}:${policy.grossMarginPct}:${policy.assumedSaveRates.concierge}:${policy.assumedSaveRates.discount}:${policy.assumedSaveRates.onboarding}:${policy.blockRefundPromises}:${policy.bannedPhrases}`
  const currentRoiKey = `${budget}:${threshold}:${holdoutPct}:${datasetVersion}:${policyKey}`
  const roiLoading = loadedRoiKey !== currentRoiKey
  const currentMetricsKey = `${auth.user?.uid ?? 'anon'}:${datasetVersion}`
  const metricsLoading =
    tab === 'evaluation' && loadedMetricsKey !== currentMetricsKey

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
    if (!accountOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountOpen(false)
        accountTrigger.current?.focus()
      }
    }
    const outside = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) {
        setAccountOpen(false)
      }
    }
    window.addEventListener('keydown', close)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', close)
      window.removeEventListener('pointerdown', outside)
    }
  }, [accountOpen])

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
    api
      .roiSimulation(budget, threshold, policy, holdoutPct)
      .then((data) => {
        if (cancelled) return
        setRoi(data)
        setSelectedId(
          (current) => current || data.customers[0]?.customerID || '',
        )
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
    Promise.all([api.metrics(), api.campaignHistory(auth.user?.uid)])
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
        : customer.offer_name === 'No Offer / Protect Margin'
          ? 'No Offer'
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

  const dismissOnboarding = () => {
    setOnboardingDismissed(true)
    const key = auth.user?.uid
      ? `churnguard_onboarding_dismissed_${auth.user.uid}`
      : 'churnguard_onboarding_dismissed'
    localStorage.setItem(key, '1')
  }

  const jumpToOutcomes = () => {
    setTab('evaluation')
    window.setTimeout(() => {
      historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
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
        expected_6m_saved_revenue: customer.expected_6m_saved_revenue,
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

  const resetDataset = () => {
    api.resetCustomerDataset()
    setDatasetSource(api.getDatasetSource())
    setSelectedId('')
    setDatasetVersion((version) => version + 1)
  }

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
    const weights = (await fetch('/data/model_weights.json').then((res) =>
      res.json(),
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
    api.setCustomerDataset(
      customers,
      choice === 'saas' ? 'B2B SaaS' : 'Fintech',
      {
        industry: choice === 'saas' ? 'B2B SaaS' : 'Fintech',
        coveragePct: 80,
        modelName: 'Base Telco Model',
        modelAuc: 0.8351,
        rawRows: rows,
        mapping,
        weights,
      },
    )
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
    } else if (action === 'shortcuts') {
      setShortcutsOpen(true)
    } else if (action === 'security') {
      setLegalTab('security')
      setLegalOpen(true)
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
      const result = await api.approveCampaign(
        {
          customer_id: selected.customerID,
          decision,
          offer_name: selected.offer_name,
          email_body: emailBody,
          analyst_email: auth.user?.email ?? '',
          cohort_group: selected.cohort_group,
          outcome: 'pending',
        },
        auth.user?.uid,
      )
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

  const initials =
    auth.user?.displayName?.charAt(0).toUpperCase() ??
    auth.user?.email?.charAt(0).toUpperCase() ??
    'U'
  const modLabel = isMac ? '⌘K' : 'Ctrl K'
  const modelLabel = datasetSource.modelName.replace(/\s+Model$/i, '')

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F5] text-[#09090B]">
      <a
        href="#main-content"
        className="sr-only z-[80] rounded-md border border-[#09090B] bg-white px-4 py-3 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      {/* 2-Tier Workspace Header */}
      <header className="sticky top-0 z-20 bg-white">
        {/* Tier 1: Slim Primary Top Bar */}
        <div className="border-b border-zinc-200">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 md:px-6">
            {/* Left: Logo + Divider + DatasetSwitcher */}
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                aria-label="Return to landing page"
                className="shrink-0 whitespace-nowrap"
              >
                <BrandLogo />
              </button>
              <span
                className="hidden h-5 w-px shrink-0 bg-zinc-200 sm:block"
                aria-hidden="true"
              />
              <DatasetSwitcher
                activeName={datasetSource.name}
                activeRows={datasetSource.rows}
                onChoose={(choice) => void switchDataset(choice)}
              />
            </div>

            {/* Center: Search / Commands Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="hidden h-9 min-w-[210px] max-w-xs flex-1 items-center justify-between gap-3 whitespace-nowrap rounded-md border border-zinc-200 bg-[#F7F7F5] px-3 text-xs text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-100 md:inline-flex"
            >
              <span className="inline-flex items-center gap-2">
                <Search size={14} aria-hidden="true" />
                <span>Search / Commands</span>
              </span>
              <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600">
                {modLabel}
              </kbd>
            </button>

            {/* Right: Actions + Account Avatar Menu */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setPolicyOpen(true)}
                aria-label="Open Policy Settings"
                className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-[#09090B] hover:bg-zinc-50 md:inline-flex"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>Policy</span>
              </button>
              <button
                type="button"
                onClick={() => setBriefOpen(true)}
                aria-label="Open Executive Brief"
                className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-[#09090B] hover:bg-zinc-50 md:inline-flex"
              >
                <FileText size={14} aria-hidden="true" />
                <span>Brief</span>
              </button>
              <button
                type="button"
                onClick={() => setConnectOpen(true)}
                className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#09090B] px-3 text-xs font-medium text-white transition hover:bg-[#059669] lg:inline-flex"
              >
                <Database size={14} aria-hidden="true" />
                <span>Connect Data</span>
              </button>

              {/* Account Avatar Menu */}
              <div ref={accountRef} className="relative hidden md:block">
                <button
                  ref={accountTrigger}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                  aria-label="Account menu"
                  onClick={() => setAccountOpen((value) => !value)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-200 bg-white pl-1 pr-2 hover:bg-zinc-50"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#09090B] text-xs font-semibold text-white">
                    {initials}
                  </span>
                  <ChevronDown
                    size={13}
                    className="text-zinc-600"
                    aria-hidden="true"
                  />
                </button>
                {accountOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-11 z-40 w-64 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg"
                  >
                    <div className="border-b border-zinc-200 px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-[#09090B]">
                        {auth.user?.displayName || 'Workspace Owner'}
                      </p>
                      <p className="mt-0.5 break-all text-xs text-zinc-600">
                        {auth.user?.email}
                      </p>
                      {policy.workspaceName && (
                        <p className="mt-1.5 inline-block rounded bg-[#F7F7F5] px-2 py-0.5 font-mono text-[10px] text-zinc-700">
                          {policy.workspaceName}
                        </p>
                      )}
                    </div>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAccountOpen(false)
                        setPolicyOpen(true)
                      }}
                      className="mt-1 flex min-h-9 w-full items-center gap-2 rounded-md px-3 text-left text-xs font-medium text-[#09090B] hover:bg-zinc-100"
                    >
                      <SlidersHorizontal size={14} aria-hidden="true" />
                      Policy Settings
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAccountOpen(false)
                        setShortcutsOpen(true)
                      }}
                      className="flex min-h-9 w-full items-center gap-2 rounded-md px-3 text-left text-xs font-medium text-[#09090B] hover:bg-zinc-100"
                    >
                      <Keyboard size={14} aria-hidden="true" />
                      Keyboard Shortcuts
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAccountOpen(false)
                        setLegalTab('security')
                        setLegalOpen(true)
                      }}
                      className="flex min-h-9 w-full items-center gap-2 rounded-md px-3 text-left text-xs font-medium text-[#09090B] hover:bg-zinc-100"
                    >
                      <Shield size={14} aria-hidden="true" />
                      Security & Privacy
                    </button>
                    <div className="my-1 border-t border-zinc-200" />
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAccountOpen(false)
                        void auth.logout().then(() => navigate('/signin'))
                      }}
                      className="flex min-h-9 w-full items-center gap-2 whitespace-nowrap rounded-md px-3 text-left text-xs font-medium text-[#B91C1C] hover:bg-rose-50"
                    >
                      <LogOut size={14} aria-hidden="true" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>

              {/* Mobile Hamburger */}
              <button
                ref={mobileMenuButton}
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white md:hidden"
              >
                <Menu size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Tier 2: Primary Navigation Tabs */}
        <nav
          aria-label="Workspace tabs"
          className="hidden border-b border-zinc-200 bg-white md:block"
        >
          <div className="mx-auto flex h-11 max-w-[1440px] items-center gap-1 px-4 md:px-6">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
                className={`inline-flex h-full shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-xs font-medium transition ${
                  tab === item.id
                    ? 'border-[#059669] text-[#09090B]'
                    : 'border-transparent text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setConnectOpen(true)}
              className="inline-flex h-full shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-3 text-xs font-medium text-zinc-600 transition hover:text-[#09090B]"
            >
              Connect Data
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileNavOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          className="fixed inset-0 z-50 bg-[#09090B]/50 md:hidden"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setMobileNavOpen(false)
          }}
        >
          <nav className="ml-auto flex h-full w-[min(88vw,340px)] flex-col border-l border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-200"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 border-b border-zinc-200 pb-4">
              <p className="text-sm font-semibold text-[#09090B]">
                {auth.user?.displayName || 'Workspace Owner'}
              </p>
              <p className="mt-0.5 break-all text-xs text-zinc-600">
                {auth.user?.email}
              </p>
              {policy.workspaceName && (
                <p className="mt-1.5 inline-block rounded bg-[#F7F7F5] px-2 py-0.5 font-mono text-[10px] text-zinc-700">
                  {policy.workspaceName}
                </p>
              )}
            </div>
            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id)
                    setMobileNavOpen(false)
                  }}
                  aria-current={tab === item.id ? 'page' : undefined}
                  className={`min-h-11 w-full rounded-md border px-4 text-left text-sm font-medium ${
                    tab === item.id
                      ? 'border-[#059669] bg-emerald-50 text-[#09090B]'
                      : 'border-zinc-200 bg-white text-zinc-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setConnectOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full rounded-md bg-[#09090B] px-4 text-left text-sm font-medium text-white"
              >
                Connect Data
              </button>
              <button
                type="button"
                onClick={() => {
                  setPolicyOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full rounded-md border border-zinc-200 px-4 text-left text-sm font-medium"
              >
                Policy Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setBriefOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full rounded-md border border-zinc-200 px-4 text-left text-sm font-medium"
              >
                Executive Brief
              </button>
              <button
                type="button"
                onClick={() => {
                  setLegalTab('security')
                  setLegalOpen(true)
                  setMobileNavOpen(false)
                }}
                className="min-h-11 w-full rounded-md border border-zinc-200 px-4 text-left text-sm font-medium"
              >
                Security & Privacy
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                void auth.logout().then(() => navigate('/signin'))
              }}
              className="mt-4 min-h-11 w-full rounded-md border border-rose-200 bg-rose-50 px-4 text-left text-sm font-medium text-[#B91C1C]"
            >
              Sign Out
            </button>
          </nav>
        </div>
      )}

      {/* Modals & Drawers */}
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

      <KeyboardShortcutsModal
        open={shortcutsOpen}
        isMac={isMac}
        onClose={() => setShortcutsOpen(false)}
      />

      <LegalTrustModal
        open={legalOpen}
        initialTab={legalTab}
        onClose={() => setLegalOpen(false)}
      />

      {/* Main Content */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 md:px-6"
      >
        {/* Tier 3: Calm Single-Line Workspace Context Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center whitespace-nowrap rounded border border-zinc-200 bg-[#F7F7F5] px-2.5 font-mono text-[11px] text-[#09090B]">
              {modelLabel} · {datasetSource.modelAuc.toFixed(4)} AUC
            </span>
            <span className="inline-flex h-6 items-center whitespace-nowrap rounded border border-zinc-200 bg-[#F7F7F5] pl-2.5 pr-1 font-mono text-[11px] text-[#09090B]">
              <span
                className={`mr-1.5 h-1.5 w-1.5 rounded-full ${
                  datasetSource.coveragePct >= 85
                    ? 'bg-[#059669]'
                    : 'bg-[#B45309]'
                }`}
                aria-hidden="true"
              />
              {datasetSource.coveragePct}% schema match
              <HelpPopover
                label="Schema Coverage"
                text="The share of model influence explained by columns present in your connected dataset."
              />
            </span>
            {!datasetSource.isTelco && (
              <button
                type="button"
                onClick={() => {
                  resetDataset()
                  showToast('Telco dataset selected')
                }}
                className="inline-flex h-6 items-center whitespace-nowrap rounded border border-zinc-200 bg-white px-2.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Switch to Telco
              </button>
            )}
          </div>
          <span className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded border border-emerald-200 bg-emerald-50 px-2.5 font-mono text-[11px] font-medium text-[#059669]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" aria-hidden="true" />
            Engine Ready
          </span>
        </div>

        {/* Dismissible First-Run Onboarding Checklist */}
        {!onboardingDismissed && history.length === 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#059669]">
                Quick Start
              </span>
              <button
                type="button"
                onClick={() => setConnectOpen(true)}
                className="whitespace-nowrap font-medium text-[#09090B] hover:text-[#059669]"
              >
                1. Connect data
              </button>
              <span className="text-zinc-300" aria-hidden="true">
                →
              </span>
              <button
                type="button"
                onClick={() => setTab('roi')}
                className="whitespace-nowrap font-medium text-[#09090B] hover:text-[#059669]"
              >
                2. Review schema match
              </button>
              <span className="text-zinc-300" aria-hidden="true">
                →
              </span>
              <button
                type="button"
                onClick={() => setPolicyOpen(true)}
                className="whitespace-nowrap font-medium text-[#09090B] hover:text-[#059669]"
              >
                3. Set retention policy
              </button>
              <span className="text-zinc-300" aria-hidden="true">
                →
              </span>
              <button
                type="button"
                onClick={() => setTab('queue')}
                className="whitespace-nowrap font-medium text-[#09090B] hover:text-[#059669]"
              >
                4. Approve &amp; track
              </button>
            </div>
            <button
              type="button"
              onClick={dismissOnboarding}
              aria-label="Dismiss quick start checklist"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-[#09090B]"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-[#B91C1C]"
          >
            <span className="flex items-center gap-2">
              <CircleAlert size={16} aria-hidden="true" /> {error}
            </span>
            <button
              type="button"
              onClick={() => setError('')}
              aria-label="Dismiss error"
              className="p-1"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Executive ROI Tab */}
        {tab === 'roi' && (
          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="inline-flex items-center rounded border border-zinc-200 bg-white pl-2 pr-0.5 py-0.5 text-[11px] font-medium text-zinc-600">
                  Net Revenue Retained
                  <HelpPopover
                    label="Net Revenue Retained"
                    text="Expected six-month revenue saved after the cost of the offer, adjusted for gross margin."
                  />
                </div>
                <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#09090B]">
                  Executive ROI
                </h1>
                <p className="mt-0.5 text-sm text-zinc-600">
                  Allocate retention budget where net profit is highest · All
                  currency in USD.
                </p>
              </div>
            </div>

            {roiLoading ? (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-28 animate-pulse rounded-lg border border-zinc-200 bg-zinc-100"
                  />
                ))}
              </div>
            ) : (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                  label="At-Risk Revenue"
                  value={money(roi?.summary.at_risk_mrr ?? 0)}
                  detail="Monthly recurring revenue at risk"
                />
                <Kpi
                  label="Recommended Spend"
                  value={money(roi?.summary.recommended_spend ?? 0)}
                  detail="Budget allocated to selected offers"
                />
                <Kpi
                  label="Projected Net Savings"
                  value={money(roi?.summary.projected_net_savings ?? 0)}
                  detail={
                    policy.grossMarginPct < 100
                      ? `6-mo gross profit (${policy.grossMarginPct}% margin)`
                      : 'Expected 6-month net value'
                  }
                  accent
                />
                <Kpi
                  label="Retention ROI"
                  value={`${roi?.summary.roi_multiplier.toFixed(2) ?? '0.00'}x`}
                  detail={`${roi?.summary.customers_targeted ?? 0} targeted · ${roi?.summary.holdout_count ?? 0} holdout`}
                />
              </div>
            )}

            {/* Calm Observed vs. Projected Strip */}
            <div className="mb-4 rounded-md border border-zinc-200 border-l-4 border-l-[#059669] bg-white px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[#059669]"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                    Observed vs. Projected
                  </span>
                  <span className="text-zinc-700">{observedStatusLine}</span>
                </div>
                <button
                  type="button"
                  onClick={jumpToOutcomes}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#059669] hover:underline"
                >
                  Log Outcomes <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
              {observedStats.resolvedCount >= 5 && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat
                    label="Offered Save Rate"
                    value={`${Math.round(observedStats.offeredRate * 100)}% (n=${observedStats.offeredCount})`}
                  />
                  <Stat
                    label="Holdout Save Rate"
                    value={`${Math.round(observedStats.holdoutRate * 100)}% (n=${observedStats.holdoutCount})`}
                  />
                  <Stat
                    label="Observed Retained"
                    value={money(observedStats.retainedValue)}
                  />
                  <Stat
                    label="Cost / Saved Acct"
                    value={money(observedStats.costPerSaved)}
                  />
                </div>
              )}
            </div>

            <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
              <aside className="rounded-lg border border-zinc-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-[#09090B]">
                  Simulation Controls
                </h2>
                <label
                  htmlFor="roi-budget"
                  className="mt-5 flex items-center justify-between text-xs font-medium text-zinc-700"
                >
                  <span>Monthly Retention Budget</span>
                  <span className="font-mono tabular-nums text-[#059669]">
                    {money(budget)}
                  </span>
                </label>
                <input
                  id="roi-budget"
                  type="range"
                  min="500"
                  max="10000"
                  step="250"
                  value={budget}
                  onChange={(event) => setBudget(Number(event.target.value))}
                  className="mt-2.5 w-full accent-[#059669]"
                />
                <div className="mt-5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="roi-threshold"
                    className="inline-flex items-center text-xs font-medium text-zinc-700"
                  >
                    Churn Risk Threshold
                    <HelpPopover
                      label="Risk Threshold"
                      text="The minimum churn probability that qualifies a customer for a retention offer."
                    />
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[#059669]">
                    {threshold.toFixed(2)}
                  </span>
                </div>
                <input
                  id="roi-threshold"
                  type="range"
                  min="0.3"
                  max="0.7"
                  step="0.05"
                  value={threshold}
                  onChange={(event) => setThreshold(Number(event.target.value))}
                  className="mt-2 w-full accent-[#059669]"
                />
                <div className="mt-5">
                  <p className="text-xs font-medium text-zinc-700">
                    Holdout Group %
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[0, 10, 20].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setHoldoutPct(pct)}
                        className={`min-h-9 rounded-md border font-mono text-xs font-semibold transition ${
                          holdoutPct === pct
                            ? 'border-[#09090B] bg-[#09090B] text-white'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] leading-4 text-zinc-600">
                    Holds back a deterministic slice of eligible accounts as a
                    control group.
                  </p>
                </div>
              </aside>

              <article className="rounded-lg border border-zinc-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#09090B]">
                    Expected Saved Revenue vs. Offer Cost
                  </h2>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                    6-Month Projection · USD
                  </span>
                </div>
                <div className="mt-4 h-[290px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={segmentChartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#E4E4E7"
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#52525B' }}
                        axisLine={{ stroke: '#E4E4E7' }}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                        tick={{ fontSize: 11, fill: '#52525B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value: unknown) => money(Number(value))}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E4E4E7',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="saved"
                        name="Expected Saved Revenue"
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="cost"
                        name="Offer Cost"
                        fill="#18181B"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>
          </section>
        )}

        {/* Retention Queue Tab */}
        {tab === 'queue' && (
          <section>
            <h1 className="text-2xl font-semibold tracking-tight text-[#09090B]">
              Retention Queue
            </h1>
            <p className="mt-0.5 text-sm text-zinc-600">
              Prioritize high-value accounts, test interventions, and approve
              outreach.
            </p>
            <div className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
              <article className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <div className="flex flex-wrap gap-2.5 border-b border-zinc-200 p-3.5">
                  <div className="relative min-w-[190px] flex-1">
                    <Search
                      className="absolute left-3 top-2.5 text-zinc-500"
                      size={16}
                      aria-hidden="true"
                    />
                    <input
                      aria-label="Search customers or risk reasons"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search customer or risk reason"
                      className="h-9 w-full rounded-md border border-zinc-200 pl-9 pr-3 text-xs"
                    />
                  </div>
                  <select
                    aria-label="Filter by offer"
                    value={offerFilter}
                    onChange={(event) => setOfferFilter(event.target.value)}
                    className="h-9 rounded-md border border-zinc-200 px-2.5 text-xs"
                  >
                    <option>All</option>
                    <option>Concierge Support</option>
                    <option>{discountOfferName(policy)}</option>
                    <option>Onboarding Guide</option>
                    <option>No Offer / Protect Margin</option>
                  </select>
                  <select
                    aria-label="Holdout group percentage"
                    value={holdoutPct}
                    onChange={(event) =>
                      setHoldoutPct(Number(event.target.value))
                    }
                    className="h-9 rounded-md border border-zinc-200 px-2.5 font-mono text-xs"
                  >
                    <option value={0}>Holdout 0%</option>
                    <option value={10}>Holdout 10%</option>
                    <option value={20}>Holdout 20%</option>
                  </select>
                  <select
                    aria-label="Filter by risk tier"
                    value={riskTier}
                    onChange={(event) => setRiskTier(event.target.value)}
                    className="h-9 rounded-md border border-zinc-200 px-2.5 text-xs"
                  >
                    <option>All</option>
                    <option>High Risk ≥ 70%</option>
                    <option>Medium Risk</option>
                    <option>Protected Margin</option>
                  </select>
                  <button
                    type="button"
                    onClick={exportQueue}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium hover:bg-zinc-50"
                  >
                    <Download size={14} aria-hidden="true" /> Export CSV
                  </button>
                </div>

                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                      <tr>
                        <th className="px-4 py-2.5">Customer</th>
                        <th className="py-2.5">Risk</th>
                        <th className="py-2.5">Bill</th>
                        <th className="py-2.5">Top Reason</th>
                        <th className="py-2.5 pr-4">Offer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.map((customer) => (
                        <tr
                          key={customer.customerID}
                          onClick={() => {
                            setSelectedId(customer.customerID)
                            setEmailBody('')
                            setGuardrails(null)
                          }}
                          className={`cursor-pointer border-t border-zinc-100 text-xs hover:bg-zinc-50 ${
                            selectedId === customer.customerID
                              ? 'bg-emerald-50/70'
                              : ''
                          }`}
                        >
                          <td className="px-4 py-2.5 font-mono font-medium">
                            {customer.customerID}
                          </td>
                          <td>
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                customer.churn_probability >= 0.7
                                  ? 'bg-rose-50 text-[#B91C1C]'
                                  : customer.churn_probability >= 0.35
                                    ? 'bg-amber-50 text-[#B45309]'
                                    : 'bg-emerald-50 text-[#059669]'
                              }`}
                            >
                              {Math.round(customer.churn_probability * 100)}%
                            </span>
                          </td>
                          <td className="font-mono tabular-nums">
                            {money(customer.MonthlyCharges)}
                          </td>
                          <td className="max-w-44 truncate text-zinc-700">
                            {customer.top_risk_reasons[0]}
                          </td>
                          <td className="max-w-44 truncate pr-4">
                            {customer.cohort_group === 'holdout' &&
                            customer.eligible ? (
                              <span className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-700">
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
                          <td
                            colSpan={5}
                            className="px-4 py-10 text-center text-sm text-zinc-600"
                          >
                            No customers match these filters.
                            <button
                              type="button"
                              onClick={() => {
                                setSearch('')
                                setOfferFilter('All')
                                setRiskTier('All')
                              }}
                              className="ml-3 min-h-9 rounded-md border border-zinc-300 bg-white px-3 text-xs font-semibold text-[#09090B]"
                            >
                              Clear Filters
                            </button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="space-y-3 p-4 md:hidden">
                  {filteredCustomers.map((customer) => (
                    <article
                      key={customer.customerID}
                      className="rounded-md border border-zinc-200 bg-white p-4"
                    >
                      <div className="flex items-center justify-between">
                        <strong className="font-mono text-sm">
                          {customer.customerID}
                        </strong>
                        <span className="font-mono text-xs font-semibold">
                          {Math.round(customer.churn_probability * 100)}%
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono text-xs text-zinc-700">
                        {money(customer.MonthlyCharges)} / mo
                      </p>
                      <p className="mt-1 text-xs text-zinc-600">
                        {customer.cohort_group === 'holdout' &&
                        customer.eligible
                          ? 'Holdout Control (No Offer)'
                          : customer.offer_name}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(customer.customerID)
                          setEmailBody('')
                          setGuardrails(null)
                        }}
                        className="mt-3 min-h-11 w-full rounded-md border border-zinc-300 text-xs font-semibold text-[#09090B]"
                      >
                        Open email drafter
                      </button>
                    </article>
                  ))}
                  {!filteredCustomers.length && (
                    <div className="rounded-md border border-zinc-200 p-5 text-sm text-zinc-600">
                      No customers match these filters.
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('')
                          setOfferFilter('All')
                          setRiskTier('All')
                        }}
                        className="mt-3 block min-h-11 rounded-md border border-zinc-300 px-4 font-semibold text-[#09090B]"
                      >
                        Clear Filters
                      </button>
                    </div>
                  )}
                </div>
              </article>

              <article className="rounded-lg border border-zinc-200 bg-white p-5">
                {selected ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                          Selected customer
                        </p>
                        <h2 className="mt-0.5 font-mono text-xl font-semibold">
                          {selected.customerID}
                        </h2>
                      </div>
                      <span className="rounded border border-zinc-200 bg-[#F7F7F5] px-2.5 py-1 text-xs font-medium text-zinc-800">
                        {selected.offer_name}
                      </span>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                      <Stat label="Tenure" value={`${selected.tenure} mo`} />
                      <Stat label="Contract" value={selected.Contract} />
                      <Stat label="Tech Support" value={selected.TechSupport} />
                      <Stat
                        label="Offer Cost"
                        value={money(selected.offer_cost)}
                      />
                      <Stat
                        label="6-mo Saved Value"
                        value={money(selected.expected_6m_saved_revenue)}
                      />
                      <Stat
                        label="Net Expected Profit"
                        value={money(selected.net_expected_profit)}
                      />
                    </dl>
                    {selected.cohort_group === 'holdout' &&
                      selected.eligible && (
                        <p className="mt-3 rounded border border-zinc-300 bg-[#F7F7F5] px-3 py-2 font-mono text-[11px] text-zinc-800">
                          Holdout Control (No Offer) — excluded from projected
                          spend for fair lift testing.
                        </p>
                      )}
                    <RiskWhatIfPanel
                      key={selected.customerID}
                      customer={selected}
                      weights={
                        api.getActiveScoringContext().weights ?? baseWeights
                      }
                      mapping={api.getActiveScoringContext().mapping}
                      rawRow={api
                        .getActiveScoringContext()
                        .rawRowFor(selected.customerID)}
                      grossMarginPct={policy.grossMarginPct}
                      onToast={showToast}
                    />
                    <button
                      type="button"
                      onClick={draftEmail}
                      className="mt-5 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-[#09090B] px-4 text-xs font-semibold text-white transition hover:bg-[#059669]"
                    >
                      <Mail size={15} aria-hidden="true" /> Draft AI Retention
                      Email
                    </button>
                    <textarea
                      aria-label="Drafted retention email"
                      value={emailBody}
                      onChange={(event) => setEmailBody(event.target.value)}
                      placeholder="Drafted email will appear here…"
                      className="mt-3 h-40 w-full rounded-md border border-zinc-200 p-3 text-xs leading-5"
                    />
                    {emailBody && (
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(emailBody)
                          showToast('Email copied')
                        }}
                        className="mt-2.5 min-h-9 rounded-md border border-zinc-300 px-3 text-xs font-semibold text-[#09090B]"
                      >
                        Copy Email
                      </button>
                    )}
                    {guardrails && (
                      <div className="mt-4 rounded-md border border-zinc-200 bg-[#F7F7F5] p-3">
                        <p className="mb-1.5 inline-flex items-center text-xs font-semibold text-[#09090B]">
                          Policy Guardrail Check
                          <HelpPopover
                            label="Policy Guardrails"
                            text="Automated checks ensuring drafted outreach respects discount caps and never promises unauthorized refunds."
                          />
                        </p>
                        {guardrails.checks.map((check) => (
                          <div
                            key={check.rule}
                            className="flex items-start gap-2 py-1 text-xs"
                          >
                            {check.passed ? (
                              <CheckCircle2
                                size={14}
                                className="mt-0.5 shrink-0 text-[#059669]"
                                aria-hidden="true"
                              />
                            ) : (
                              <XCircle
                                size={14}
                                className="mt-0.5 shrink-0 text-[#B91C1C]"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              <b>{check.rule}</b>: {check.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-4 flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => recordCampaign('approved')}
                        disabled={!emailBody}
                        className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-[#059669] px-3 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        <CheckCircle2 size={15} aria-hidden="true" /> Approve &amp;
                        Log
                      </button>
                      <button
                        type="button"
                        onClick={() => recordCampaign('dismissed')}
                        className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md border border-zinc-300 px-3 text-xs font-semibold text-[#09090B]"
                      >
                        <XCircle size={15} aria-hidden="true" /> Dismiss
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-zinc-600">
                    Select a customer to inspect risk drivers and draft outreach.
                  </p>
                )}
              </article>
            </div>
          </section>
        )}

        {/* Model Evaluation Tab */}
        {tab === 'evaluation' && (
          <section>
            <h1 className="text-2xl font-semibold tracking-tight text-[#09090B]">
              Model Evaluation
            </h1>
            <p className="mt-0.5 inline-flex items-center text-sm text-zinc-600">
              Model performance, feature drivers, profit thresholds, and logged
              outcomes.
              <HelpPopover
                label="ROC-AUC"
                text="A score from 0 to 1 showing how well the model ranks churn risk."
              />
            </p>
            {metricsLoading ? (
              <div className="mt-5 h-48 animate-pulse rounded-lg border border-zinc-200 bg-zinc-100" />
            ) : (
              <article className="mt-5 overflow-x-auto rounded-lg border border-zinc-200 bg-white">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                    <tr>
                      <th className="px-5 py-3">Model</th>
                      <th>Accuracy</th>
                      <th>Precision</th>
                      <th>Recall</th>
                      <th>F1-Score</th>
                      <th>ROC-AUC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics &&
                      Object.entries(metrics.models).map(([name, values]) => {
                        const label =
                          name === 'majority_baseline'
                            ? 'Baseline'
                            : name === 'logistic_regression'
                              ? 'Logistic Regression'
                              : 'Random Forest'
                        const winner = metrics.best_model === name
                        return (
                          <tr
                            key={name}
                            className={`border-t border-zinc-100 text-xs ${
                              winner ? 'bg-emerald-50/60' : ''
                            }`}
                          >
                            <td className="px-5 py-3 font-medium">
                              {label}
                              {winner && (
                                <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#059669]">
                                  Winner
                                </span>
                              )}
                            </td>
                            <td className="font-mono tabular-nums">
                              {values.accuracy.toFixed(3)}
                            </td>
                            <td className="font-mono tabular-nums">
                              {values.precision.toFixed(3)}
                            </td>
                            <td className="font-mono tabular-nums">
                              {values.recall.toFixed(3)}
                            </td>
                            <td className="font-mono tabular-nums">
                              {values.f1_score.toFixed(3)}
                            </td>
                            <td className="font-mono tabular-nums">
                              {values.roc_auc.toFixed(3)}
                            </td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </article>
            )}

            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <article className="rounded-lg border border-zinc-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-[#09090B]">
                  Top 8 Feature Importances
                </h2>
                <div className="mt-4 h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={metrics?.top_feature_importances ?? []}
                      layout="vertical"
                      margin={{ left: 90 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke="#E4E4E7"
                      />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#52525B' }}
                        axisLine={{ stroke: '#E4E4E7' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="feature"
                        width={130}
                        tick={{ fontSize: 11, fill: '#52525B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E4E4E7',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="importance"
                        fill="#059669"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>

              <article className="rounded-lg border border-zinc-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-[#09090B]">
                  Threshold vs. Profit
                </h2>
                <div className="mt-4 h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={metrics?.threshold_vs_profit ?? []}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#E4E4E7"
                      />
                      <XAxis
                        dataKey="threshold"
                        tick={{ fontSize: 11, fill: '#52525B' }}
                        axisLine={{ stroke: '#E4E4E7' }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                        tick={{ fontSize: 11, fill: '#52525B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value: unknown) => money(Number(value))}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E4E4E7',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="profit"
                        stroke="#059669"
                        strokeWidth={2.5}
                        dot={{ fill: '#09090B', r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>

            <article
              ref={historyRef}
              className="mt-5 overflow-hidden rounded-lg border border-zinc-200 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#09090B]">
                    Approved Campaign History
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {observedStatusLine}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportHistory}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium hover:bg-zinc-50"
                >
                  <Download size={14} aria-hidden="true" /> Export History CSV
                </button>
              </div>
              {history.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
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
                        <tr
                          key={`${record.id ?? record.customer_id}-${index}`}
                          className="border-t border-zinc-100"
                        >
                          <td className="px-5 py-3 font-mono font-medium">
                            {record.customer_id}
                          </td>
                          <td>
                            <span className="rounded border border-zinc-200 bg-[#F7F7F5] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-700">
                              {record.cohort_group ?? 'offered'}
                            </span>
                          </td>
                          <td className="capitalize">{record.decision}</td>
                          <td>{record.offer_name}</td>
                          <td>
                            <div className="inline-flex gap-1 py-1">
                              {(['pending', 'retained', 'churned'] as const).map(
                                (status) => (
                                  <button
                                    key={status}
                                    type="button"
                                    onClick={() =>
                                      void handleOutcomeChange(record, status)
                                    }
                                    className={`rounded border px-2 py-1 font-mono text-[10px] uppercase ${
                                      (record.outcome ?? 'pending') === status
                                        ? status === 'retained'
                                          ? 'border-[#059669] bg-[#059669] text-white'
                                          : status === 'churned'
                                            ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                                            : 'border-[#09090B] bg-[#09090B] text-white'
                                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                                    }`}
                                  >
                                    {status}
                                  </button>
                                ),
                              )}
                            </div>
                          </td>
                          <td className="text-zinc-600">
                            {new Date(record.timestamp).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-sm text-zinc-600">
                  No campaign decisions have been logged yet.
                </div>
              )}
            </article>
          </section>
        )}
      </main>

      <AppFooter compact />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-[70] rounded-md border border-[#09090B] bg-[#09090B] px-4 py-3 font-mono text-xs text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-[#F7F7F5] p-2.5">
      <dt className="text-[11px] text-zinc-600">{label}</dt>
      <dd className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#09090B]">
        {value}
      </dd>
    </div>
  )
}

export default App
