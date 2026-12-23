import { Printer, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { InsightCard } from '../services/insightsEngine'
import type { PolicySettings } from '../services/policySettings'
import type { RoiSimulation } from '../services/retentionEngine'
import { BrandLogo } from './BrandLogo'

const money = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)

interface ExecutiveBriefProps {
  open: boolean
  onClose: () => void
  roi: RoiSimulation | null
  budget: number
  threshold: number
  policy: PolicySettings
  dataset: {
    name: string
    industry: string
    rows: number
    modelName: string
    modelAuc: number
  }
  observedStatusLine: string
  significanceLine?: string
  insights?: InsightCard[]
}

function ExecutiveBriefContent({
  onClose,
  roi,
  budget,
  threshold,
  policy,
  dataset,
  observedStatusLine,
  significanceLine,
  insights = [],
}: Omit<ExecutiveBriefProps, 'open'>) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    closeButton.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previousFocus.current?.focus()
    }
  }, [onClose])

  const topAccounts = [...(roi?.customers ?? [])]
    .filter((customer) => customer.churn_probability >= threshold)
    .sort((a, b) => b.MonthlyCharges - a.MonthlyCharges)
    .slice(0, 10)

  const [generatedAt] = useState(() =>
    new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Executive Brief"
      className="executive-brief-overlay fixed inset-0 z-[70] overflow-y-auto bg-[#09090B]/60 p-3 sm:p-6"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="executive-brief-sheet mx-auto max-w-4xl border border-[#09090B] bg-white text-[#09090B] shadow-2xl">
        <div className="print-hide sticky top-0 z-10 flex items-center justify-between border-b border-[#09090B] bg-[#F7F7F5] px-5 py-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-700">
            Executive Brief Preview
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 items-center gap-2 bg-[#09090B] px-4 text-xs font-semibold text-white transition hover:bg-[#059669]"
            >
              <Printer size={14} aria-hidden="true" /> Print / Save as PDF
            </button>
            <button
              ref={closeButton}
              type="button"
              onClick={onClose}
              aria-label="Close Executive Brief"
              className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#09090B] bg-white"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <article className="space-y-6 p-6 sm:p-10">
          <header className="flex flex-col justify-between gap-4 border-b-2 border-[#09090B] pb-5 sm:flex-row sm:items-end">
            <div>
              <BrandLogo />
              {policy.workspaceName && (
                <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#059669]">
                  {policy.workspaceName}
                </p>
              )}
              <h1 className="mt-2 text-2xl font-bold tracking-tight">
                Retention ROI & Policy Brief
              </h1>
            </div>
            <div className="font-mono text-[11px] leading-5 text-zinc-700 sm:text-right">
              <p>Generated: {generatedAt}</p>
              <p>
                Dataset: {dataset.name} ({dataset.industry}) ·{' '}
                {dataset.rows.toLocaleString()} rows
              </p>
              <p>
                Model: {dataset.modelName} · {dataset.modelAuc.toFixed(4)} ROC-AUC
              </p>
            </div>
          </header>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              ['At-Risk MRR', money(roi?.summary.at_risk_mrr ?? 0)],
              ['Monthly Budget', money(budget)],
              ['Recommended Spend', money(roi?.summary.recommended_spend ?? 0)],
              [
                policy.grossMarginPct < 100
                  ? 'Projected Margin Saved'
                  : 'Projected Net Saved',
                money(roi?.summary.projected_net_savings ?? 0),
              ],
              ['Retention ROI', `${roi?.summary.roi_multiplier.toFixed(2) ?? '0.00'}x`],
              [
                'Holdout Control',
                `${roi?.summary.holdout_pct ?? 0}% (${roi?.summary.holdout_count ?? 0} acct)`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="border border-[#09090B] bg-[#F7F7F5] p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
                  {label}
                </p>
                <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#09090B]">
                  {value}
                </p>
              </div>
            ))}
          </section>

          <section className="border border-zinc-300 bg-white p-4 text-xs leading-6 text-zinc-700">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#059669]">
              Active Policy Settings
            </h2>
            <p className="mt-1.5 font-mono text-[11px] text-[#09090B]">
              Max Discount: {policy.maxDiscountPct}% ×{' '}
              {policy.discountDurationMonths} mo · Concierge Cost:{' '}
              {money(policy.conciergeCost)} · Gross Margin:{' '}
              {policy.grossMarginPct}% · Threshold: {threshold.toFixed(2)} ·
              Refund Block: {policy.blockRefundPromises ? 'On' : 'Off'}
            </p>
            <p className="mt-2">{observedStatusLine}</p>
            {significanceLine && (
              <p className="mt-1 font-mono text-[11px] text-zinc-700">
                {significanceLine}
              </p>
            )}
          </section>

          {insights.length > 0 && (
            <section className="break-inside-avoid border border-zinc-300 bg-white p-4">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#059669]">
                Key Automated Insights
              </h2>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-zinc-700">
                {insights.map((item) => (
                  <li key={item.id}>
                    <strong>{item.headline}:</strong> {item.detail}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
              4-Segment Offer Allocation
            </h2>
            <div className="mt-2 overflow-x-auto border border-[#09090B]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#09090B] font-mono text-[10px] uppercase text-white">
                  <tr>
                    <th className="px-3 py-2.5">Segment</th>
                    <th className="px-3 py-2.5 text-right">Eligible</th>
                    <th className="px-3 py-2.5 text-right">Targeted</th>
                    <th className="px-3 py-2.5 text-right">Spend</th>
                    <th className="px-3 py-2.5 text-right">Net Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {(roi?.segment_breakdown ?? []).map((row) => (
                    <tr key={row.offer_name} className="border-t border-zinc-200">
                      <td className="px-3 py-2 font-medium">{row.offer_name}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {row.customers}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {row.allocated}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {money(row.spend)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#059669]">
                        {money(row.projected_net_savings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="break-inside-avoid">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
              Top 10 Highest-Value At-Risk Accounts
            </h2>
            <div className="mt-2 overflow-x-auto border border-[#09090B]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#09090B] font-mono text-[10px] uppercase text-white">
                  <tr>
                    <th className="px-3 py-2.5">Customer ID</th>
                    <th className="px-3 py-2.5 text-right">Risk</th>
                    <th className="px-3 py-2.5 text-right">MRR</th>
                    <th className="px-3 py-2.5">Assigned Offer</th>
                    <th className="px-3 py-2.5">Primary Driver</th>
                  </tr>
                </thead>
                <tbody>
                  {topAccounts.map((customer) => (
                    <tr key={customer.customerID} className="border-t border-zinc-200">
                      <td className="px-3 py-2 font-mono">{customer.customerID}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {Math.round(customer.churn_probability * 100)}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {money(customer.MonthlyCharges)}
                      </td>
                      <td className="px-3 py-2">{customer.offer_name}</td>
                      <td className="px-3 py-2 text-zinc-700">
                        {customer.top_risk_reasons[0]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </article>
      </div>
    </div>
  )
}

export function ExecutiveBriefModal(props: ExecutiveBriefProps) {
  if (!props.open) return null
  return <ExecutiveBriefContent {...props} />
}
