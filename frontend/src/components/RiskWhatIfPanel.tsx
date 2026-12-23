import { Copy, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  scoreCustomerRow,
  type ColumnMapping,
  type ModelWeights,
} from '../services/inferenceEngine'
import type { EnrichedCustomer } from '../services/retentionEngine'

interface ScenarioToggle {
  id: 'annual' | 'autopay' | 'support' | 'bill'
  label: string
  supported: boolean
}

function readableFeature(name: string): string {
  return name
    .replace(/^numeric__/, '')
    .replace(/^categorical__/, '')
    .replace(/_/g, ' ')
    .replace(/\b([A-Z])/g, ' $1')
    .replace(/\s+/g, ' ')
    .trim()
}

const money = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)

export function RiskWhatIfPanel({
  customer,
  weights,
  mapping,
  rawRow,
  grossMarginPct,
  onToast,
}: {
  customer: EnrichedCustomer
  weights: ModelWeights | null
  mapping: ColumnMapping
  rawRow: Record<string, unknown> | null
  grossMarginPct: number
  onToast: (message: string) => void
}) {
  const [active, setActive] = useState<Record<string, boolean>>({})

  const baseRow = useMemo<Record<string, unknown>>(
    () =>
      rawRow ?? {
        customerID: customer.customerID,
        tenure: customer.tenure,
        MonthlyCharges: customer.MonthlyCharges,
        Contract: customer.Contract,
        InternetService: customer.InternetService,
        TechSupport: customer.TechSupport,
        PaymentMethod: customer.PaymentMethod,
      },
    [rawRow, customer],
  )

  const toggles = useMemo<ScenarioToggle[]>(() => {
    const source = new Set(weights?.source_features ?? [])
    const items: ScenarioToggle[] = [
      {
        id: 'annual',
        label: 'Switch to Annual Contract',
        supported: source.has('Contract'),
      },
      {
        id: 'autopay',
        label: 'Enable Automatic Payment',
        supported: source.has('PaymentMethod'),
      },
      {
        id: 'support',
        label: 'Add Tech Support',
        supported: source.has('TechSupport'),
      },
      {
        id: 'bill',
        label: 'Test 10% Lower Bill',
        supported: source.has('MonthlyCharges'),
      },
    ]
    return items.filter((item) => item.supported)
  }, [weights])

  const originalScore = useMemo(() => {
    if (!weights) return null
    return scoreCustomerRow(baseRow, mapping, weights)
  }, [baseRow, mapping, weights])

  const simulatedRow = useMemo(() => {
    const copy: Record<string, unknown> = { ...baseRow }
    const colFor = (field: string) => mapping[field] || field
    if (active.annual) copy[colFor('Contract')] = 'One year'
    if (active.autopay) {
      copy[colFor('PaymentMethod')] = 'Bank transfer (automatic)'
    }
    if (active.support) copy[colFor('TechSupport')] = 'Yes'
    if (active.bill) {
      const current = Number(copy[colFor('MonthlyCharges')])
      if (Number.isFinite(current)) {
        copy[colFor('MonthlyCharges')] = Math.round(current * 90) / 100
      }
    }
    return copy
  }, [baseRow, mapping, active])

  const simulatedScore = useMemo(() => {
    if (!weights) return null
    return scoreCustomerRow(simulatedRow, mapping, weights)
  }, [simulatedRow, mapping, weights])

  const riskDrivers = useMemo(() => {
    if (!originalScore) return { up: [], down: [], maxAbs: 1 }
    const up = originalScore.logit_contributions
      .filter((item) => item.contribution > 0.01)
      .sort((a, b) => b.contribution - a.contribution)
      .slice(0, 3)
    const down = originalScore.logit_contributions
      .filter((item) => item.contribution < -0.01)
      .sort((a, b) => a.contribution - b.contribution)
      .slice(0, 2)
    const maxAbs = Math.max(
      0.01,
      ...up.map((item) => Math.abs(item.contribution)),
      ...down.map((item) => Math.abs(item.contribution)),
    )
    return { up, down, maxAbs }
  }, [originalScore])

  const hasChanges = Object.values(active).some(Boolean)
  const originalPct = Math.round(
    (originalScore?.churn_probability ?? customer.churn_probability) * 100,
  )
  const simulatedPct = Math.round(
    (simulatedScore?.churn_probability ?? customer.churn_probability) * 100,
  )
  const deltaPts = simulatedPct - originalPct
  const sixMonthValueProtected =
    Math.max(
      0,
      (originalScore?.churn_probability ?? customer.churn_probability) -
        (simulatedScore?.churn_probability ?? customer.churn_probability),
    ) *
    6 *
    customer.MonthlyCharges *
    (grossMarginPct / 100)

  const copySummary = async () => {
    const chosen = toggles
      .filter((item) => active[item.id])
      .map((item) => item.label)
    const summary =
      `ChurnGuard What-If Summary — ${customer.customerID}\n` +
      `Scenarios: ${chosen.length ? chosen.join(', ') : 'Baseline (none toggled)'}\n` +
      `Risk Score: ${originalPct}% → ${simulatedPct}% (${deltaPts > 0 ? '+' : ''}${deltaPts} pts)\n` +
      `Est. 6-Month Value Protected: ${money(sixMonthValueProtected)} vs. Offer Cost: ${money(customer.offer_cost)}\n` +
      `Note: Estimates show how the current model scores a similar profile—not guaranteed causal lift.`
    await navigator.clipboard.writeText(summary)
    onToast('Action summary copied')
  }

  return (
    <div className="mt-5 space-y-4 border-t border-zinc-200 pt-5">
      <div>
        <h4 className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
          Risk Driver Breakdown
        </h4>
        {weights && (riskDrivers.up.length > 0 || riskDrivers.down.length > 0) ? (
          <div className="mt-3 space-y-2">
            {riskDrivers.up.map((item) => (
              <div key={`up-${item.feature}`} className="text-xs">
                <div className="mb-1 flex justify-between gap-2">
                  <span className="truncate text-[#09090B]">
                    {readableFeature(item.feature)}
                  </span>
                  <span className="font-mono tabular-nums text-[#BE123C]">
                    +{item.contribution.toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-zinc-200">
                  <div
                    className="h-full bg-[#E11D48]"
                    style={{
                      width: `${Math.min(100, (Math.abs(item.contribution) / riskDrivers.maxAbs) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
            {riskDrivers.down.map((item) => (
              <div key={`down-${item.feature}`} className="text-xs">
                <div className="mb-1 flex justify-between gap-2">
                  <span className="truncate text-[#09090B]">
                    {readableFeature(item.feature)}
                  </span>
                  <span className="font-mono tabular-nums text-[#059669]">
                    {item.contribution.toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-zinc-200">
                  <div
                    className="h-full bg-[#059669]"
                    style={{
                      width: `${Math.min(100, (Math.abs(item.contribution) / riskDrivers.maxAbs) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-zinc-600">
            {customer.top_risk_reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
            {!weights && (
              <li className="list-none -ml-4 pt-1 text-[11px] text-zinc-600">
                Pre-scored dataset detected—feature-level weights unavailable.
              </li>
            )}
          </ul>
        )}
      </div>

      {weights && toggles.length > 0 && (
        <div className="border border-[#09090B] bg-[#F7F7F5] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#09090B]">
              What-If Simulator
            </h4>
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span>{originalPct}%</span>
              <span aria-hidden="true">→</span>
              <strong className={deltaPts < 0 ? 'text-[#059669]' : deltaPts > 0 ? 'text-[#BE123C]' : 'text-[#09090B]'}>
                {simulatedPct}%
              </strong>
              {hasChanges && (
                <span className={`px-1.5 py-0.5 text-[10px] font-semibold ${deltaPts < 0 ? 'bg-emerald-100 text-emerald-800' : deltaPts > 0 ? 'bg-rose-100 text-rose-800' : 'bg-zinc-200 text-zinc-700'}`}>
                  {deltaPts > 0 ? '+' : ''}{deltaPts} pts
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {toggles.map((toggle) => (
              <label
                key={toggle.id}
                className={`flex min-h-11 cursor-pointer items-center gap-2 border px-2.5 py-2 text-xs font-medium ${
                  active[toggle.id]
                    ? 'border-[#059669] bg-emerald-50 text-[#09090B]'
                    : 'border-zinc-300 bg-white text-zinc-800'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(active[toggle.id])}
                  onChange={(event) =>
                    setActive((current) => ({
                      ...current,
                      [toggle.id]: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 shrink-0 accent-[#059669]"
                />
                <span>{toggle.label}</span>
              </label>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-300 pt-2.5 font-mono text-[11px] tabular-nums">
            <span>
              Est. 6-mo value protected: <strong>{money(sixMonthValueProtected)}</strong>
            </span>
            <span>
              Offer cost: <strong>{money(customer.offer_cost)}</strong>
            </span>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-zinc-600">
            Estimates show how the current model scores a similar profile—not guaranteed causal lift.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copySummary()}
              className="inline-flex min-h-10 items-center gap-1.5 border border-[#09090B] bg-white px-3 text-xs font-semibold text-[#09090B]"
            >
              <Copy size={13} aria-hidden="true" /> Copy Action Summary
            </button>
            <button
              type="button"
              onClick={() => setActive({})}
              disabled={!hasChanges}
              className="inline-flex min-h-10 items-center gap-1.5 border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 disabled:opacity-40"
            >
              <RotateCcw size={13} aria-hidden="true" /> Reset Scenario
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
