import { ArrowRight, Check, Code2, Minus, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { LandingProductPreview } from '../components/LandingProductPreview'
import { LegalTrustModal, type LegalTab } from '../components/LegalTrustModal'
import { useAuth } from '../context/authUtils'
import {
  COMPARISON_ROWS,
  FAQ_ITEMS,
  INDUSTRY_PLAYBOOKS,
  SECURITY_CARDS,
  VERIFIED_MODEL_AUC,
  WORKFLOW_STEPS,
  type IndustryId,
} from '../data/landingContent'

const matrixRows = [
  ['Concierge Support', '$10', '35%'],
  ['15% Loyalty Cap', '15% × 3 mo', '45%'],
  ['$0 Onboarding', '$0', '20%'],
  ['Protect Margin / No Offer', '$0', '0%'],
] as const

export function LandingPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [budget, setBudget] = useState(2000)
  const [activeIndustry, setActiveIndustry] = useState<IndustryId>('saas')
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [legalOpen, setLegalOpen] = useState(false)
  const [legalTab, setLegalTab] = useState<LegalTab>('security')

  const openLegal = (tab: LegalTab) => {
    setLegalTab(tab)
    setLegalOpen(true)
  }

  const calculator = useMemo(() => {
    const blanketWaste = budget * 0.22
    const netRetained = budget * 0.68
    return {
      blanketWaste,
      netRetained,
      marginSaved: netRetained - blanketWaste,
    }
  }, [budget])

  const money = (value: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value)

  const industry =
    INDUSTRY_PLAYBOOKS.find((item) => item.id === activeIndustry) ??
    INDUSTRY_PLAYBOOKS[0]

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F7F7F5] text-[#09090B] architectural-grid">
      <a
        href="#main-content"
        className="sr-only z-[80] border border-[#09090B] bg-white px-4 py-3 text-sm font-semibold text-[#09090B] focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      {/* Sticky Single-Line Top Rail */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-[#F7F7F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-5 lg:px-8">
          <div className="flex shrink-0 items-center gap-4">
            <Link to="/" aria-label="ChurnGuard home" className="shrink-0 whitespace-nowrap">
              <BrandLogo />
            </Link>
            <span className="hidden whitespace-nowrap border-l border-zinc-300 pl-4 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600 xl:block">
              MODEL: LOG-REG {VERIFIED_MODEL_AUC} AUC
            </span>
          </div>

          <nav
            aria-label="Landing sections"
            className="hidden items-center gap-6 lg:flex"
          >
            {[
              ['#preview', 'Preview'],
              ['#industries', 'Industries'],
              ['#compare', 'Compare'],
              ['#security', 'Security'],
              ['#faq', 'FAQ'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="shrink-0 whitespace-nowrap text-xs font-medium text-zinc-600 transition hover:text-[#09090B]"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <Link
              to="/signin"
              className="shrink-0 whitespace-nowrap text-sm font-semibold text-[#09090B] hover:underline"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => navigate(user ? '/app' : '/signup')}
              className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-none bg-[#09090B] px-3.5 text-sm font-semibold text-white transition hover:bg-[#059669] sm:px-5"
            >
              {user ? 'Open Workspace' : 'Get Started'}
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-5 lg:px-8"
      >
        {/* 01 / Hero + Margin Calculator */}
        <section
          id="calculator"
          className="scroll-mt-20 grid border border-[#18181B] bg-white lg:grid-cols-[3fr_2fr]"
        >
          <div className="flex min-h-[420px] flex-col justify-between border-b border-[#18181B] p-6 sm:min-h-[520px] sm:p-8 lg:border-b-0 lg:border-r lg:p-12">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#059669]">
              Revenue Terminal / 01 / Margin Calculator
            </p>
            <div>
              <h1 className="max-w-4xl text-[clamp(2.25rem,7vw,7.5rem)] font-black leading-[0.9] tracking-[-0.06em]">
                Stop Paying Customers Who Were Never Leaving.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-zinc-700 sm:mt-8 md:text-lg">
                Connect raw customer data from any subscription business.
                ChurnGuard maps your columns, scores churn in the browser, and
                allocates retention spend only to profitable actions.
              </p>
              <button
                type="button"
                onClick={() => navigate(user ? '/app' : '/signup')}
                className="mt-7 min-h-12 rounded-none bg-[#09090B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#059669] sm:mt-8 sm:py-4"
              >
                Launch Workspace{' '}
                <ArrowRight className="ml-1 inline h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex min-h-[420px] flex-col bg-[#09090B] p-6 text-white sm:min-h-[520px] sm:p-8 lg:p-10">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-300">
                Margin Leak Calculator
              </p>
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
            </div>
            <div className="mt-14">
              <p className="font-mono text-xs uppercase tracking-widest text-zinc-300">
                Monthly Retention Budget
              </p>
              <p className="mt-3 font-mono text-4xl font-semibold tabular-nums sm:text-5xl">
                {money(budget)}
              </p>
              <input
                aria-label="Monthly retention budget"
                type="range"
                min="1000"
                max="10000"
                step="250"
                value={budget}
                onChange={(event) => setBudget(Number(event.target.value))}
                className="mt-8 w-full accent-[#059669]"
              />
              <div className="mt-10 grid gap-px bg-zinc-700">
                <div className="flex items-center justify-between gap-2 bg-[#09090B] py-4">
                  <span className="text-sm text-zinc-300">
                    Blanket Discount Waste
                  </span>
                  <strong className="font-mono text-lg tabular-nums text-[#F43F5E]">
                    {money(calculator.blanketWaste)}
                  </strong>
                </div>
                <div className="mt-6 space-y-4">
                  <div>
                    <div className="mb-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                      <span>Blanket 20% Discount Waste</span>
                      <span>
                        {Math.round((calculator.blanketWaste / budget) * 100)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden bg-zinc-800">
                      <div
                        className="h-full bg-[#F43F5E] transition-all duration-300"
                        style={{
                          width: `${Math.min(100, (calculator.blanketWaste / budget) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                      <span>ChurnGuard 4-Segment Net Retained</span>
                      <span>
                        {Math.round((calculator.netRetained / budget) * 100)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden bg-zinc-800">
                      <div
                        className="h-full bg-[#059669] transition-all duration-300"
                        style={{
                          width: `${Math.min(100, (calculator.netRetained / budget) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 bg-[#09090B] py-4">
                  <span className="text-sm text-zinc-300">
                    ChurnGuard 4-Segment Net Retained
                  </span>
                  <strong className="font-mono text-lg tabular-nums text-[#10B981]">
                    {money(calculator.netRetained)}
                  </strong>
                </div>
              </div>
              <div className="mt-8 border-t border-zinc-700 pt-6">
                <p className="font-mono text-xs uppercase tracking-widest text-zinc-300">
                  Margin Saved
                </p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#10B981]">
                  {money(calculator.marginSaved)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 02–04 Strip */}
        <section className="grid border border-[#18181B] bg-white lg:grid-cols-[1.4fr_0.8fr_1fr]">
          <div className="border-b border-[#18181B] p-6 sm:p-7 lg:border-b-0 lg:border-r">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
              02 / Decision Matrix
            </p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">
              Four segments. One margin rule.
            </h2>
            <div className="mt-7 overflow-hidden border border-zinc-300">
              {matrixRows.map(([segment, cost, rate]) => (
                <div
                  key={segment}
                  className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-zinc-200 px-3 py-3 text-sm last:border-b-0 sm:gap-4 sm:px-4"
                >
                  <span className="font-medium">{segment}</span>
                  <span className="font-mono text-xs text-zinc-600">{cost}</span>
                  <span className="font-mono text-xs font-semibold text-[#059669]">
                    {rate}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-b border-[#18181B] bg-[#09090B] p-6 text-white sm:p-7 lg:border-b-0 lg:border-r">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-300">
              03 / Policy Guardrails
            </p>
            <div className="mt-7 border border-zinc-700 bg-zinc-950 p-5 font-mono text-xs leading-7">
              <p className="text-zinc-300">POLICY CHECK / LIVE</p>
              <p className="mt-3 text-[#10B981]">
                <Check className="mr-2 inline h-4 w-4" aria-hidden="true" />
                Discount &lt;= 15% cap
              </p>
              <p className="text-[#10B981]">
                <Check className="mr-2 inline h-4 w-4" aria-hidden="true" />
                Zero refund hallucination
              </p>
              <p className="text-[#10B981]">
                <Check className="mr-2 inline h-4 w-4" aria-hidden="true" />
                Human sign-off required
              </p>
              <p className="mt-4 text-zinc-300">STATUS: APPROVED</p>
            </div>
          </div>

          <div className="p-6 sm:p-7">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
              04 / Universal Connections
            </p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">
              Bring your own customer data.
            </h2>
            <div className="mt-7 space-y-3 font-mono text-xs">
              {[
                'CSV / JSON Upload',
                'Google Sheets / Supabase',
                'HTTPS REST API',
              ].map((item) => (
                <div key={item} className="border border-zinc-300 px-4 py-3">
                  {item}
                </div>
              ))}
              <div className="text-center text-zinc-600" aria-hidden="true">
                ↓
              </div>
              <div className="bg-[#059669] px-4 py-3 font-semibold text-white">
                Universal Schema Mapper
              </div>
              <div className="text-center text-zinc-600" aria-hidden="true">
                ↓
              </div>
              <div className="border border-[#18181B] px-4 py-3 font-semibold">
                In-Browser Model Scoring
              </div>
            </div>
            <p className="mt-5 text-xs leading-5 text-zinc-600">
              Optional custom training on historical labels. Zero database
              credentials stored.
            </p>
          </div>
        </section>

        {/* 05 / Interactive Product Preview */}
        <section id="preview" className="scroll-mt-20 space-y-4 pt-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#059669]">
                05 / Interactive Product Preview
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                Inspect the workflow before you sign in.
              </h2>
            </div>
          </div>
          <LandingProductPreview />
        </section>

        {/* 06 / Built for Any Subscription Business */}
        <section id="industries" className="scroll-mt-20 space-y-4 pt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
                06 / Built for Any Subscription Business
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                Industry playbooks out of the box.
              </h2>
            </div>
            <div
              role="tablist"
              aria-label="Industry playbooks"
              className="flex flex-wrap gap-2"
            >
              {INDUSTRY_PLAYBOOKS.map((item) => (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={activeIndustry === item.id}
                  onClick={() => setActiveIndustry(item.id)}
                  className={`min-h-10 border px-4 text-xs font-semibold transition ${
                    activeIndustry === item.id
                      ? 'border-[#09090B] bg-[#09090B] text-white'
                      : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid border border-[#18181B] bg-white lg:grid-cols-2">
            <div className="border-b border-[#18181B] p-6 sm:p-8 lg:border-b-0 lg:border-r">
              <p className="font-mono text-xs uppercase tracking-wider text-[#059669]">
                {industry.priorGuidance}
              </p>
              <h3 className="mt-3 text-lg font-semibold">Typical Columns</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {industry.aliases.map((alias) => (
                  <code
                    key={alias}
                    className="border border-zinc-200 bg-[#F7F7F5] px-2.5 py-1 font-mono text-xs"
                  >
                    {alias}
                  </code>
                ))}
              </div>
              <h3 className="mt-6 text-lg font-semibold">Key Churn Signals</h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-700">
                {industry.signals.map((signal) => (
                  <li key={signal} className="flex items-start gap-2">
                    <Check
                      size={15}
                      className="mt-1 shrink-0 text-[#059669]"
                      aria-hidden="true"
                    />
                    <span>{signal}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col justify-between p-6 sm:p-8">
              <div>
                <h3 className="text-lg font-semibold">Recommended Actions</h3>
                <ul className="mt-3 space-y-2.5 text-sm text-zinc-700">
                  {industry.actions.map((action) => (
                    <li
                      key={action}
                      className="border border-zinc-200 bg-[#F7F7F5] px-4 py-3"
                    >
                      {action}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-6 border-t border-zinc-200 pt-4 text-xs leading-6 text-zinc-600">
                {industry.transferNote}
              </p>
            </div>
          </div>
        </section>

        {/* 07 / Workflow Rail */}
        <section id="workflow" className="scroll-mt-20 space-y-4 pt-6">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
            07 / Workflow Rail
          </p>
          <div className="grid border border-[#18181B] bg-white md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item, idx) => (
              <div
                key={item.step}
                className={`p-6 ${
                  idx < WORKFLOW_STEPS.length - 1
                    ? 'border-b border-zinc-200 md:border-r lg:border-b-0'
                    : ''
                }`}
              >
                <p className="font-mono text-xs font-semibold text-[#059669]">
                  {item.step}
                </p>
                <h3 className="mt-2 text-lg font-bold tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-zinc-600">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 08 / Why Profit-Aware Wins */}
        <section id="compare" className="scroll-mt-20 space-y-4 pt-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
              08 / Why Profit-Aware Wins
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Compare retention approaches side by side.
            </h2>
          </div>
          <div className="overflow-x-auto border border-[#18181B] bg-white">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-zinc-200 bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                <tr>
                  <th className="px-5 py-3.5">Capability</th>
                  <th className="px-5 py-3.5">Blanket Discounting</th>
                  <th className="px-5 py-3.5">Churn-Only Dashboard</th>
                  <th className="border-t-4 border-t-[#09090B] bg-white px-5 py-3.5 text-[#09090B]">
                    ChurnGuard
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.metric} className="border-t border-zinc-200">
                    <td className="px-5 py-3.5 font-medium text-[#09090B]">
                      {row.metric}
                    </td>
                    <td className="px-5 py-3.5 text-zinc-600">{row.blanket}</td>
                    <td className="px-5 py-3.5 text-zinc-600">
                      {row.churnOnly}
                    </td>
                    <td className="bg-emerald-50/40 px-5 py-3.5 font-medium text-[#09090B]">
                      <Check
                        size={14}
                        className="mr-1.5 inline text-[#059669]"
                        aria-hidden="true"
                      />
                      {row.churnGuard}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 09 / Technical Rigor & Security */}
        <section id="security" className="scroll-mt-20 space-y-4 pt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
                09 / Technical Rigor &amp; Security
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                Verified engineering, zero hidden black boxes.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openLegal('security')}
              className="text-xs font-semibold text-[#059669] hover:underline"
            >
              Read Full Security &amp; Privacy Details →
            </button>
          </div>

          <div className="grid grid-cols-2 border border-[#18181B] bg-white lg:grid-cols-4">
            {[
              ['Base Model ROC-AUC', VERIFIED_MODEL_AUC],
              ['Python-to-TS Parity', '< 1e-4'],
              ['DB Passwords Stored', '0'],
              ['Data Isolation', 'Per-UID'],
            ].map(([label, value], idx) => (
              <div
                key={label}
                className={`p-5 ${
                  idx % 2 === 0 ? 'border-r border-zinc-200' : ''
                } ${idx < 2 ? 'border-b border-zinc-200 lg:border-b-0' : ''} ${
                  idx === 1 ? 'lg:border-r lg:border-zinc-200' : ''
                }`}
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                  {label}
                </p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#09090B]">
                  {value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid border border-[#18181B] bg-white md:grid-cols-2 lg:grid-cols-3">
            {SECURITY_CARDS.map((card, idx) => (
              <article
                key={card.title}
                className={`p-6 ${
                  idx < 3 ? 'border-b border-zinc-200' : ''
                } ${idx % 3 !== 2 ? 'lg:border-r lg:border-zinc-200' : ''} ${
                  idx % 2 === 0 ? 'md:border-r md:border-zinc-200 lg:border-r' : ''
                }`}
              >
                <h3 className="text-sm font-semibold text-[#09090B]">
                  {card.title}
                </h3>
                <p className="mt-2 text-xs leading-5 text-zinc-600">
                  {card.detail}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* 10 / Technical FAQ */}
        <section id="faq" className="scroll-mt-20 space-y-4 pt-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">
              10 / Technical FAQ
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Answers for engineers and revenue leaders.
            </h2>
          </div>
          <div className="divide-y divide-zinc-200 border border-[#18181B] bg-white">
            {FAQ_ITEMS.map((item, index) => {
              const isOpen = openFaq === index
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${index}`}
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#09090B] hover:bg-zinc-50 sm:px-6"
                  >
                    <span>{item.question}</span>
                    {isOpen ? (
                      <Minus size={16} className="shrink-0" aria-hidden="true" />
                    ) : (
                      <Plus size={16} className="shrink-0" aria-hidden="true" />
                    )}
                  </button>
                  {isOpen && (
                    <div
                      id={`faq-panel-${index}`}
                      className="px-5 pb-5 text-sm leading-6 text-zinc-700 sm:px-6"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Closing Conversion Band */}
        <section className="mt-6 border border-[#09090B] bg-[#09090B] p-8 text-white md:p-14">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#10B981]">
            Ready When You Are
          </p>
          <h2 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
            Protect retention margin before the next billing cycle.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-300">
            Connect raw subscription data, verify data quality and leakage in
            seconds, and allocate every retention dollar where net profit is
            highest.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate(user ? '/app' : '/signup')}
              className="inline-flex min-h-11 items-center bg-[#059669] px-6 text-sm font-semibold text-white transition hover:bg-[#10B981]"
            >
              {user ? 'Open Workspace' : 'Create Account'}
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
            </button>
            <Link
              to="/signin"
              className="inline-flex min-h-11 items-center border border-zinc-600 px-6 text-sm font-semibold text-white transition hover:bg-zinc-800"
            >
              Sign In
            </Link>
            <a
              href="https://github.com/kovidanand/Churn-Rescue-AI"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-300 hover:text-white hover:underline"
            >
              <Code2 size={15} aria-hidden="true" />
              Inspect Code on GitHub ↗
            </a>
          </div>
        </section>
      </main>

      {/* 4-Column Editorial Footer */}
      <footer className="mt-8 border-t border-zinc-200 bg-white">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-10 sm:grid-cols-2 sm:px-5 lg:grid-cols-4 lg:px-8">
          <div>
            <BrandLogo />
            <p className="mt-3 text-xs leading-5 text-zinc-600">
              Profit-aware subscription retention engine powered by calibrated
              in-browser ML.
            </p>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-zinc-600">
              USD projections · Decision-support estimates
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
              Product
            </p>
            <ul className="mt-3 space-y-2 text-xs text-zinc-700">
              <li><a href="#calculator" className="hover:underline">Margin Calculator</a></li>
              <li><a href="#preview" className="hover:underline">Product Preview</a></li>
              <li><a href="#industries" className="hover:underline">Industries</a></li>
              <li><a href="#compare" className="hover:underline">Comparison</a></li>
              <li><a href="#faq" className="hover:underline">FAQ</a></li>
            </ul>
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
              Workspace
            </p>
            <ul className="mt-3 space-y-2 text-xs text-zinc-700">
              <li><Link to="/signin" className="hover:underline">Sign In</Link></li>
              <li><Link to="/signup" className="hover:underline">Create Account</Link></li>
              <li>
                <a
                  href="https://github.com/kovidanand/Churn-Rescue-AI"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline"
                >
                  GitHub Repository
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/kovidanand/Churn-Rescue-AI#readme"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline"
                >
                  Case-Study README
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
              Trust &amp; Legal
            </p>
            <ul className="mt-3 space-y-2 text-xs text-zinc-700">
              <li>
                <button
                  type="button"
                  onClick={() => openLegal('security')}
                  className="hover:underline"
                >
                  Security &amp; Data Handling
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openLegal('privacy')}
                  className="hover:underline"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openLegal('terms')}
                  className="hover:underline"
                >
                  Terms of Use
                </button>
              </li>
            </ul>
          </div>
        </div>
      </footer>

      <LegalTrustModal
        open={legalOpen}
        initialTab={legalTab}
        onClose={() => setLegalOpen(false)}
      />
    </div>
  )
}
