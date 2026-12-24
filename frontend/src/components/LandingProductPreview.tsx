import { AlertTriangle, Check, CheckCircle2, ShieldAlert } from 'lucide-react'
import { useState } from 'react'

type PreviewTab = 'audit' | 'risk' | 'routing' | 'holdout'

const PREVIEW_TABS: Array<{ id: PreviewTab; label: string }> = [
  { id: 'audit', label: 'Data Audit & Mapping' },
  { id: 'risk', label: 'Risk & What-If' },
  { id: 'routing', label: 'Routing & Guardrails' },
  { id: 'holdout', label: 'Holdout & Significance' },
]

export function LandingProductPreview() {
  const [tab, setTab] = useState<PreviewTab>('audit')
  const [annualBilling, setAnnualBilling] = useState(false)
  const [autoPay, setAutoPay] = useState(false)

  // Deterministic illustrative risk profile for the preview panel only
  const baseRisk = 72
  const simulatedRisk = Math.max(
    18,
    baseRisk - (annualBilling ? 24 : 0) - (autoPay ? 11 : 0),
  )
  const delta = simulatedRisk - baseRisk
  const protected6m = Math.round(((baseRisk - simulatedRisk) / 100) * 6 * 120)

  return (
    <div className="border border-[#18181B] bg-white">
      {/* Editorial Console Frame Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#18181B] bg-[#09090B] px-4 py-3 text-white sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#059669]" aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-300">
            ChurnGuard Workspace · Sample Output
          </span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          Product Preview · Illustrative Profile
        </span>
      </div>

      {/* Accessible Tab Bar */}
      <div
        role="tablist"
        aria-label="Product preview panels"
        className="flex flex-wrap border-b border-zinc-200 bg-[#F7F7F5] px-2 pt-2 sm:px-4"
      >
        {PREVIEW_TABS.map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            id={`preview-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`preview-panel-${item.id}`}
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap border-b-2 px-3 py-3 text-xs font-medium transition sm:px-4 ${
              tab === item.id
                ? 'border-[#059669] bg-white text-[#09090B]'
                : 'border-transparent text-zinc-600 hover:text-[#09090B]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Panels */}
      <div className="p-5 sm:p-8">
        {tab === 'audit' && (
          <div
            role="tabpanel"
            id="preview-panel-audit"
            aria-labelledby="preview-tab-audit"
            className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#09090B]">
                  Universal Schema Mapping
                </h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#059669]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" aria-hidden="true" />
                  82% schema match
                </span>
              </div>
              <div className="mt-4 divide-y divide-zinc-200 border border-zinc-200 font-mono text-xs">
                {[
                  ['account_id', 'customer_id', 'Mapped'],
                  ['mrr_usd', 'monthly_charges', 'Mapped'],
                  ['months_subscribed', 'tenure_months', 'Mapped'],
                  ['billing_cycle', 'contract', 'Mapped'],
                ].map(([src, dst, status]) => (
                  <div
                    key={src}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="text-[#09090B]">
                      {src}{' '}
                      <span className="text-zinc-500" aria-hidden="true">
                        →
                      </span>{' '}
                      <strong className="text-[#059669]">{dst}</strong>
                    </span>
                    <span className="text-[10px] uppercase text-zinc-600">
                      {status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="border border-amber-300 bg-amber-50 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#B45309]">
                    <AlertTriangle size={14} aria-hidden="true" />
                    Leakage Alert
                  </span>
                  <span className="rounded border border-amber-400 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#B45309]">
                    Exclude
                  </span>
                </div>
                <p className="mt-2 font-mono text-[11px] text-[#09090B]">
                  cancel_reason
                </p>
                <p className="mt-1 leading-5 text-zinc-700">
                  Matches post-outcome column pattern. Exclude before training to
                  keep holdout evaluations honest.
                </p>
              </div>
              <div className="border border-emerald-200 bg-emerald-50 p-4 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-[#059669]">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Row Quality Checks Passed
                </p>
                <p className="mt-1.5 leading-5 text-zinc-700">
                  0 duplicate customer IDs · 0 negative MRR values · 1-click
                  median imputation ready for sparse numeric cells.
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === 'risk' && (
          <div
            role="tabpanel"
            id="preview-panel-risk"
            aria-labelledby="preview-tab-risk"
            className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]"
          >
            <div>
              <h3 className="text-base font-semibold text-[#09090B]">
                Per-Customer Risk Driver Breakdown
              </h3>
              <p className="mt-1 text-xs text-zinc-600">
                Standardized logit contributions pushing churn risk up (crimson)
                or down (emerald).
              </p>
              <div className="mt-4 space-y-3 text-xs">
                {[
                  { label: 'New month-to-month account (≤ 12 mo)', val: '+0.84', width: '92%', up: true },
                  { label: 'Manual payment method', val: '+0.51', width: '58%', up: true },
                  { label: 'No tech support add-on', val: '+0.34', width: '40%', up: true },
                  { label: 'Long-term tenure stability', val: '−0.42', width: '48%', up: false },
                  { label: 'Active bundle depth', val: '−0.26', width: '30%', up: false },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="mb-1 flex justify-between gap-2">
                      <span className="text-[#09090B]">{item.label}</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          item.up ? 'text-[#B91C1C]' : 'text-[#059669]'
                        }`}
                      >
                        {item.val}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-zinc-200">
                      <div
                        className={`h-full transition-all duration-300 ${
                          item.up ? 'bg-[#B91C1C]' : 'bg-[#059669]'
                        }`}
                        style={{ width: item.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#09090B] bg-[#F7F7F5] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                  Interactive What-If
                </p>
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {baseRisk}% →{' '}
                  <span
                    className={delta < 0 ? 'text-[#059669]' : 'text-[#09090B]'}
                  >
                    {simulatedRisk}%
                  </span>
                </span>
              </div>
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  aria-pressed={annualBilling}
                  onClick={() => setAnnualBilling((v) => !v)}
                  className={`flex min-h-11 w-full items-center justify-between border px-3.5 text-left text-xs font-medium transition ${
                    annualBilling
                      ? 'border-[#059669] bg-emerald-50 text-[#09090B]'
                      : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  <span>Switch to Annual Billing</span>
                  <span className="font-mono text-[10px] uppercase text-[#059669]">
                    {annualBilling ? 'Applied' : 'Toggle'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={autoPay}
                  onClick={() => setAutoPay((v) => !v)}
                  className={`flex min-h-11 w-full items-center justify-between border px-3.5 text-left text-xs font-medium transition ${
                    autoPay
                      ? 'border-[#059669] bg-emerald-50 text-[#09090B]'
                      : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  <span>Enable Auto-Pay</span>
                  <span className="font-mono text-[10px] uppercase text-[#059669]">
                    {autoPay ? 'Applied' : 'Toggle'}
                  </span>
                </button>
              </div>
              <div className="mt-5 border-t border-zinc-300 pt-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-600">Est. 6-mo value protected</span>
                  <strong className="font-mono tabular-nums text-[#059669]">
                    ${protected6m}
                  </strong>
                </div>
                <p className="mt-2 text-[11px] leading-4 text-zinc-600">
                  Illustrative profile calculation—shows how the model scores a
                  similar profile, not guaranteed causal lift.
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === 'routing' && (
          <div
            role="tabpanel"
            id="preview-panel-routing"
            aria-labelledby="preview-tab-routing"
            className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]"
          >
            <div className="border border-zinc-200 bg-[#F7F7F5] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                  Drafted Outreach Snippet
                </span>
                <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#B45309]">
                  Involuntary / Dunning Recovery
                </span>
              </div>
              <p className="mt-3 text-xs leading-6 text-zinc-800">
                <strong>Subject:</strong> We would like to help keep your account
                active
              </p>
              <p className="mt-2 text-xs leading-6 text-zinc-700">
                Hi there — we noticed a recent payment issue on your account.
                Before your next billing cycle, our team can help update your
                payment method and review your plan options so service continues
                without interruption.
              </p>
            </div>
            <div className="space-y-3">
              <div className="border border-[#09090B] bg-[#09090B] p-5 font-mono text-xs leading-7 text-white">
                <p className="text-zinc-400">POLICY CHECK / SAMPLE</p>
                <p className="mt-3 text-[#10B981]">
                  <Check className="mr-2 inline h-4 w-4" aria-hidden="true" />
                  Discount ≤ 15% cap
                </p>
                <p className="text-[#10B981]">
                  <Check className="mr-2 inline h-4 w-4" aria-hidden="true" />
                  No unauthorized refund promise
                </p>
                <p className="text-[#10B981]">
                  <Check className="mr-2 inline h-4 w-4" aria-hidden="true" />
                  Human approval required
                </p>
              </div>
              <p className="flex items-start gap-2 text-xs text-zinc-600">
                <ShieldAlert
                  size={15}
                  className="mt-0.5 shrink-0 text-[#B45309]"
                  aria-hidden="true"
                />
                Payment-failure accounts are routed to dunning recovery first so
                loyalty margin is never wasted on billing friction.
              </p>
            </div>
          </div>
        )}

        {tab === 'holdout' && (
          <div
            role="tabpanel"
            id="preview-panel-holdout"
            aria-labelledby="preview-tab-holdout"
            className="grid gap-6 lg:grid-cols-2"
          >
            <div className="border border-zinc-200 p-5">
              <h3 className="text-base font-semibold text-[#09090B]">
                Offered vs. Holdout Control
              </h3>
              <p className="mt-1 text-xs text-zinc-600">
                Illustrative closed-loop retention comparison with deterministic
                control assignment.
              </p>
              <div className="mt-5 space-y-4 text-xs">
                <div>
                  <div className="mb-1 flex justify-between font-mono">
                    <span>Offered Group (sample)</span>
                    <strong className="text-[#059669]">78% retained</strong>
                  </div>
                  <div className="h-3 w-full bg-zinc-200">
                    <div className="h-full w-[78%] bg-[#059669]" />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between font-mono">
                    <span>Holdout Control (no offer)</span>
                    <strong className="text-zinc-700">68% retained</strong>
                  </div>
                  <div className="h-3 w-full bg-zinc-200">
                    <div className="h-full w-[68%] bg-[#18181B]" />
                  </div>
                </div>
              </div>
            </div>
            <div className="flex flex-col justify-between border border-zinc-200 bg-[#F7F7F5] p-5 text-xs">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                  Statistical Rigor
                </p>
                <p className="mt-2 font-mono text-sm font-semibold text-[#09090B]">
                  Two-proportion z-test · 95% CI on lift
                </p>
                <p className="mt-2 leading-5 text-zinc-700">
                  ChurnGuard reports whether observed retention lift is
                  statistically significant (α = 0.05) before you scale spend.
                </p>
              </div>
              <p className="mt-4 border-t border-zinc-300 pt-3 font-mono text-[11px] text-zinc-700">
                80%-power guidance: e.g. ~1,400–1,600 resolved accounts per group
                to reliably detect a +5 pt lift.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
