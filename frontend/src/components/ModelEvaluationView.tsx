import { CheckCircle2, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MetricsResponse } from '../services/api'
import {
  computeDriftStatus,
  computeProfitCurve,
  computeSegmentInsights,
} from '../services/evaluationMetrics'
import { computeTenureHazardBuckets } from '../services/insightsEngine'
import type { PolicySettings } from '../services/policySettings'
import type { ScoredCustomer } from '../services/retentionEngine'
import { HelpPopover } from './HelpPopover'

const money = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)

interface Props {
  metrics: MetricsResponse | null
  metricsLoading: boolean
  customers: ScoredCustomer[]
  baselineDistribution?: number[]
  policy: PolicySettings
  budget: number
  threshold: number
  onApplyThreshold: (nextThreshold: number) => void
  historySection: ReactNode
}

export function ModelEvaluationView({
  metrics,
  metricsLoading,
  customers,
  baselineDistribution,
  policy,
  budget,
  threshold,
  onApplyThreshold,
  historySection,
}: Props) {
  const [guideOpen, setGuideOpen] = useState(false)

  const drift = useMemo(
    () =>
      computeDriftStatus(
        customers.map((c) => c.churn_probability),
        baselineDistribution ?? metrics?.baseline_score_distribution,
      ),
    [customers, baselineDistribution, metrics?.baseline_score_distribution],
  )

  const profitAnalysis = useMemo(
    () => computeProfitCurve(customers, policy, budget),
    [customers, policy, budget],
  )

  const segmentInsights = useMemo(
    () => computeSegmentInsights(customers, threshold),
    [customers, threshold],
  )

  const tenureHazard = useMemo(
    () => computeTenureHazardBuckets(customers),
    [customers],
  )

  const nearestThresholdRow = useMemo(() => {
    const curve = metrics?.threshold_curve ?? []
    if (!curve.length) return null
    return curve.reduce((best, row) =>
      Math.abs(row.threshold - threshold) < Math.abs(best.threshold - threshold)
        ? row
        : best,
    )
  }, [metrics?.threshold_curve, threshold])

  const reliabilityData = useMemo(() => {
    const rows = metrics?.reliability_curve?.promoted ?? []
    return rows.map((row) => ({
      bin: row.bin_label,
      predicted: Math.round(row.mean_predicted * 1000) / 10,
      actual: Math.round(row.actual_rate * 1000) / 10,
      count: row.count,
    }))
  }, [metrics?.reliability_curve])

  const top20Gain = metrics?.gains_curve?.find((g) => g.population_pct === 20)
  const promotedBrier = metrics?.promotion_summary?.promoted_brier
  const driverData = useMemo(
    () =>
      (metrics?.feature_drivers ?? []).slice(0, 12).map((d) => ({
        name: d.label.length > 28 ? `${d.label.slice(0, 27)}…` : d.label,
        fullLabel: d.label,
        coef: d.coefficient,
      })),
    [metrics?.feature_drivers],
  )

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#09090B]">
            Model Evaluation
          </h1>
          <p className="mt-0.5 inline-flex items-center text-sm text-zinc-600">
            5-fold stratified CV diagnostics, calibration, profit peak, and
            live cohort insights.
            <HelpPopover
              label="ROC-AUC"
              text="A score from 0 to 1 showing how well the model ranks churners above retained customers."
            />
          </p>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-[#09090B] hover:bg-zinc-50"
        >
          Training Guide
          {guideOpen ? (
            <ChevronUp size={14} aria-hidden="true" />
          ) : (
            <ChevronDown size={14} aria-hidden="true" />
          )}
        </button>
      </div>

      {guideOpen && (
        <article className="rounded-lg border border-zinc-200 bg-white p-5 text-xs leading-6 text-zinc-700">
          <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#059669]">
            In-App Training &amp; Validation Guide
          </h2>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            <div>
              <p className="font-semibold text-[#09090B]">1. Zero-Leakage Prep</p>
              <p className="mt-1">
                All scalers, encoders, and Platt calibration parameters are fit
                strictly inside cross-validation folds. Blank TotalCharges rows
                (tenure = 0) are preserved as 0.0 so brand-new customers stay
                scored accurately.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#09090B]">2. Reading Metrics</p>
              <p className="mt-1">
                Use <strong>PR-AUC</strong> and <strong>Top-Decile Lift</strong>{' '}
                to judge how efficiently outreach catches churners, and{' '}
                <strong>Brier Score</strong> (lower is better) to judge whether
                predicted probabilities match reality.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#09090B]">3. Drift &amp; Retraining</p>
              <p className="mt-1">
                Monitor the <strong>PSI Drift</strong> badge below. Values below{' '}
                <code>0.10</code> are stable; above <code>0.25</code> means your
                active dataset shifted and a custom retrain is recommended.
              </p>
            </div>
          </div>
        </article>
      )}

      {/* Score Drift (PSI) Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-200 border-l-4 bg-white px-4 py-2.5 text-xs ${
          drift.label === 'Stable'
            ? 'border-l-[#059669]'
            : drift.label === 'Moderate Shift'
              ? 'border-l-[#B45309]'
              : 'border-l-[#B91C1C]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
            Score Drift (PSI)
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
              drift.label === 'Stable'
                ? 'bg-emerald-50 text-[#059669]'
                : drift.label === 'Moderate Shift'
                  ? 'bg-amber-50 text-[#B45309]'
                  : 'bg-rose-50 text-[#B91C1C]'
            }`}
          >
            {drift.label} · {drift.psi.toFixed(3)}
          </span>
          <span className="text-zinc-700">{drift.guidance}</span>
        </div>
        <HelpPopover
          label="PSI Drift"
          text="Population Stability Index measures whether today's score distribution shifted from the training baseline (<0.10 stable, 0.10–0.25 moderate, ≥0.25 high)."
        />
      </div>

      {/* 1. 5-Fold CV Benchmark Table */}
      {metricsLoading ? (
        <div className="h-44 animate-pulse rounded-lg border border-zinc-200 bg-zinc-100" />
      ) : (
        <article className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-[#09090B]">
              5-Fold Stratified CV Benchmark
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-600">
              {metrics?.dataset?.cleaned_rows?.toLocaleString() ?? '7,043'} rows
              · {metrics?.dataset?.tenure_zero_rows ?? 0} tenure=0 kept
            </span>
          </div>
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
              <tr>
                <th className="px-5 py-2.5">Model</th>
                <th>ROC-AUC (± std)</th>
                <th>PR-AUC</th>
                <th>Top-Decile Lift</th>
                <th>F1 @ 0.50</th>
                <th>Brier ↓</th>
                <th>Log Loss ↓</th>
              </tr>
            </thead>
            <tbody>
              {metrics?.cv_models
                ? Object.entries(metrics.cv_models).map(([key, info]) => {
                    const m = info.metrics
                    return (
                      <tr
                        key={key}
                        className={`border-t border-zinc-100 ${
                          info.deployed ? 'bg-emerald-50/50' : ''
                        }`}
                      >
                        <td className="px-5 py-3 font-medium text-[#09090B]">
                          {info.label}
                          {info.deployed && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#059669]">
                              <CheckCircle2 size={10} aria-hidden="true" />
                              Live in Browser
                            </span>
                          )}
                        </td>
                        <td className="font-mono tabular-nums">
                          {m.roc_auc.mean.toFixed(4)} ±{' '}
                          {m.roc_auc.std.toFixed(4)}
                        </td>
                        <td className="font-mono tabular-nums">
                          {m.pr_auc.mean.toFixed(4)}
                        </td>
                        <td className="font-mono tabular-nums">
                          {m.top_decile_lift.mean.toFixed(2)}×
                        </td>
                        <td className="font-mono tabular-nums">
                          {m.f1.mean.toFixed(3)}
                        </td>
                        <td className="font-mono tabular-nums">
                          {m.brier_score.mean.toFixed(4)}
                        </td>
                        <td className="font-mono tabular-nums">
                          {m.log_loss.mean.toFixed(4)}
                        </td>
                      </tr>
                    )
                  })
                : null}
            </tbody>
          </table>
        </article>
      )}

      {/* 2 & 3. Reliability Curve + Cumulative Gains */}
      <div className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
                Reality Check (Reliability Curve)
                <HelpPopover
                  label="Reliability Curve"
                  text="Compares the model's average predicted churn % against the actual % of customers who churned in each bin."
                />
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                {typeof promotedBrier === 'number'
                  ? `Brier Score ${promotedBrier.toFixed(4)} — lower values indicate tighter probability calibration.`
                  : 'Closer bars mean better probability calibration.'}
              </p>
            </div>
          </div>
          <div className="mt-4 h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reliabilityData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E4E4E7"
                />
                <XAxis
                  dataKey="bin"
                  tick={{ fontSize: 10, fill: '#52525B' }}
                  axisLine={{ stroke: '#E4E4E7' }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  tick={{ fontSize: 11, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: unknown) => `${v}%`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E4E4E7',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="predicted"
                  name="Predicted %"
                  fill="#18181B"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="actual"
                  name="Actually Left %"
                  fill="#059669"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
                Cumulative Gains &amp; Lift
                <HelpPopover
                  label="Cumulative Gains"
                  text="Shows what share of real churners you capture by contacting only the highest-risk deciles."
                />
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                {top20Gain
                  ? `Top 20% catches ${Math.round(top20Gain.churners_captured_pct)}% of churners — ${top20Gain.lift.toFixed(1)}× better than random.`
                  : 'Compares model targeting against random outreach.'}
              </p>
            </div>
          </div>
          <div className="mt-4 h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metrics?.gains_curve ?? []}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E4E4E7"
                />
                <XAxis
                  dataKey="population_pct"
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#52525B' }}
                  axisLine={{ stroke: '#E4E4E7' }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: unknown) => `${v}%`}
                  labelFormatter={(l) => `Top ${l}% contacted`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E4E4E7',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="churners_captured_pct"
                  name="ChurnGuard Model"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#059669' }}
                />
                <Line
                  type="linear"
                  dataKey="random_pct"
                  name="Random Baseline"
                  stroke="#71717A"
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>

      {/* 4. Policy Profit Curve + Live 2x2 Confusion Matrix */}
      <div className="grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
        <article className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
                Policy Profit Threshold Curve
                <HelpPopover
                  label="Profit Threshold Curve"
                  text="Sweeps thresholds 0.10–0.90 using your active Policy Settings and budget to locate the peak projected net profit."
                />
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600">
                Peak projected profit:{' '}
                <strong className="font-mono text-[#059669]">
                  {money(profitAnalysis.peakProfit)}
                </strong>{' '}
                at threshold{' '}
                <strong className="font-mono">
                  {profitAnalysis.optimalThreshold.toFixed(2)}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyThreshold(profitAnalysis.optimalThreshold)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#09090B] px-3 text-xs font-medium text-white transition hover:bg-[#059669]"
            >
              <Sparkles size={13} aria-hidden="true" />
              Apply Optimal ({profitAnalysis.optimalThreshold.toFixed(2)})
            </button>
          </div>
          <div className="mt-4 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={profitAnalysis.points}>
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
                  formatter={(v: unknown) => money(Number(v))}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E4E4E7',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  x={threshold}
                  stroke="#18181B"
                  strokeDasharray="3 3"
                  label={{
                    value: `Active ${threshold.toFixed(2)}`,
                    fontSize: 10,
                    fill: '#18181B',
                    position: 'top',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="profit"
                  name="Projected Net Saved"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 2.5, fill: '#09090B' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="rounded-lg border border-zinc-200 bg-white p-5">
          <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
            2×2 Confusion Matrix
            <HelpPopover
              label="Confusion Matrix"
              text="Shows how many churners were caught (TP), false alarms (FP), missed churners (FN), and correctly cleared accounts (TN) at the active threshold."
            />
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600">
            Telco 5-fold OOF @ threshold{' '}
            <span className="font-mono font-semibold">
              {nearestThresholdRow?.threshold.toFixed(2) ?? threshold.toFixed(2)}
            </span>
          </p>
          {nearestThresholdRow ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3">
                  <p className="font-mono text-[10px] uppercase text-[#059669]">
                    True Positives
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#09090B]">
                    {nearestThresholdRow.tp.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-zinc-600">Churners caught</p>
                </div>
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
                  <p className="font-mono text-[10px] uppercase text-[#B45309]">
                    False Positives
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#09090B]">
                    {nearestThresholdRow.fp.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-zinc-600">False alarms</p>
                </div>
                <div className="rounded-md border border-rose-200 bg-rose-50 p-3">
                  <p className="font-mono text-[10px] uppercase text-[#B91C1C]">
                    False Negatives
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#09090B]">
                    {nearestThresholdRow.fn.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-zinc-600">Missed churners</p>
                </div>
                <div className="rounded-md border border-zinc-200 bg-[#F7F7F5] p-3">
                  <p className="font-mono text-[10px] uppercase text-zinc-600">
                    True Negatives
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#09090B]">
                    {nearestThresholdRow.tn.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-zinc-600">Cleared retained</p>
                </div>
              </div>
              <div className="mt-3 flex justify-between font-mono text-[11px] text-zinc-700">
                <span>Precision: {(nearestThresholdRow.precision * 100).toFixed(1)}%</span>
                <span>Recall: {(nearestThresholdRow.recall * 100).toFixed(1)}%</span>
                <span>F1: {nearestThresholdRow.f1.toFixed(3)}</span>
              </div>
            </>
          ) : (
            <p className="mt-6 text-xs text-zinc-600">
              Threshold curve unavailable.
            </p>
          )}
        </article>
      </div>

      {/* 5. Diverging Feature Drivers + Active Dataset Cohort Insights */}
      <div className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-lg border border-zinc-200 bg-white p-5">
          <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
            Global Feature Drivers
            <HelpPopover
              label="Global Feature Drivers"
              text="Positive coefficients (crimson) raise churn odds; negative coefficients (emerald) reduce churn odds."
            />
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600">
            Shows statistical association, not causation—validate offers with
            Holdout Groups.
          </p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={driverData}
                layout="vertical"
                margin={{ left: 20, right: 16 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={true}
                  horizontal={false}
                  stroke="#E4E4E7"
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#52525B' }}
                  axisLine={{ stroke: '#E4E4E7' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={165}
                  tick={{ fontSize: 10, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine x={0} stroke="#09090B" />
                <Tooltip
                  formatter={(v: unknown) => Number(v).toFixed(3)}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E4E4E7',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="coef" name="Standardized Coef">
                  {driverData.map((entry) => (
                    <Cell
                      key={entry.fullLabel}
                      fill={entry.coef >= 0 ? '#B91C1C' : '#059669'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-[#09090B]">
              Active Dataset Cohort Insights
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              At-risk MRR grouped by contract, tenure, and risk tier (threshold{' '}
              {threshold.toFixed(2)}).
            </p>
          </div>
          <table className="w-full min-w-[420px] text-left text-xs">
            <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
              <tr>
                <th className="px-4 py-2.5">Segment</th>
                <th>Dim</th>
                <th className="text-right">Accts</th>
                <th className="text-right">Avg Risk</th>
                <th className="px-4 text-right">At-Risk MRR</th>
              </tr>
            </thead>
            <tbody>
              {segmentInsights.slice(0, 10).map((row) => (
                <tr
                  key={`${row.dimension}-${row.group}`}
                  className="border-t border-zinc-100"
                >
                  <td className="px-4 py-2.5 font-medium text-[#09090B]">
                    {row.group}
                  </td>
                  <td className="text-zinc-600">{row.dimension}</td>
                  <td className="text-right font-mono tabular-nums">
                    {row.count}
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {row.avgRiskPct}%
                  </td>
                  <td className="px-4 text-right font-mono font-semibold tabular-nums text-[#B91C1C]">
                    {money(row.atRiskMrr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </div>

      {/* 6. Tenure Hazard Chart */}
      <article className="rounded-lg border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
              Tenure / Cohort Risk &amp; Hazard Curve
              <HelpPopover
                label="Tenure Hazard"
                text="Groups accounts by tenure bucket to reveal whether churn spikes during onboarding (0–3 mo) or renewal windows."
              />
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Average modeled churn risk % by customer tenure bucket.
            </p>
          </div>
        </div>
        <div className="mt-4 h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={tenureHazard}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E4E4E7"
              />
              <XAxis
                dataKey="bucket"
                tick={{ fontSize: 11, fill: '#52525B' }}
                axisLine={{ stroke: '#E4E4E7' }}
                tickLine={false}
              />
              <YAxis
                unit="%"
                tick={{ fontSize: 11, fill: '#52525B' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(v: unknown, name: unknown) =>
                  name === 'Avg Risk %' ? `${v}%` : money(Number(v))
                }
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E4E4E7',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                dataKey="avgRiskPct"
                name="Avg Risk %"
                fill="#B91C1C"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>

      {/* 7. Subgroup Calibration Audit */}
      {(metrics?.subgroup_audit?.length ?? 0) > 0 && (
        <article className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-5 py-3">
            <h2 className="inline-flex items-center text-sm font-semibold text-[#09090B]">
              Subgroup Calibration &amp; Risk Audit
              <HelpPopover
                label="Subgroup Audit"
                text="Checks calibration gap (predicted minus actual) across key segments so no group is systematically over- or under-scored."
              />
            </h2>
          </div>
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-zinc-600">
              <tr>
                <th className="px-5 py-2.5">Dimension</th>
                <th>Group</th>
                <th className="text-right">Count</th>
                <th className="text-right">Actual Churn</th>
                <th className="text-right">Predicted</th>
                <th className="text-right">Gap</th>
                <th className="text-right">Brier</th>
                <th className="px-5 text-right">MRR at Risk</th>
              </tr>
            </thead>
            <tbody>
              {(metrics?.subgroup_audit ?? []).map((row) => (
                <tr
                  key={`${row.dimension}-${row.group}`}
                  className="border-t border-zinc-100"
                >
                  <td className="px-5 py-2.5 font-mono text-[11px] text-zinc-600">
                    {row.dimension}
                  </td>
                  <td className="font-medium text-[#09090B]">{row.group}</td>
                  <td className="text-right font-mono tabular-nums">
                    {row.count}
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {(row.actual_churn_rate * 100).toFixed(1)}%
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {(row.mean_predicted * 100).toFixed(1)}%
                  </td>
                  <td
                    className={`text-right font-mono tabular-nums ${
                      Math.abs(row.calibration_gap) > 0.04
                        ? 'text-[#B45309]'
                        : 'text-[#059669]'
                    }`}
                  >
                    {row.calibration_gap > 0 ? '+' : ''}
                    {(row.calibration_gap * 100).toFixed(1)}%
                  </td>
                  <td className="text-right font-mono tabular-nums">
                    {row.brier_score.toFixed(4)}
                  </td>
                  <td className="px-5 text-right font-mono tabular-nums">
                    {money(row.mrr_at_risk)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      )}

      {historySection}
    </section>
  )
}
