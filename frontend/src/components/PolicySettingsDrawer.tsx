import { RotateCcw, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  DEFAULT_POLICY_SETTINGS,
  normalizePolicySettings,
  type PolicySettings,
} from '../services/policySettings'
import { HelpPopover } from './HelpPopover'

function PolicySettingsBody({
  initialSettings,
  onSave,
  onClose,
}: {
  initialSettings: PolicySettings
  onSave: (settings: PolicySettings) => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState<PolicySettings>(() =>
    normalizePolicySettings(initialSettings),
  )
  const [saving, setSaving] = useState(false)
  const previousFocus = useRef<HTMLElement | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    closeButton.current?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      previousFocus.current?.focus()
    }
  }, [onClose])

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(normalizePolicySettings(draft))
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Policy Settings"
      className="fixed inset-0 z-[60] flex justify-end bg-[#09090B]/50"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[#09090B] bg-[#F7F7F5] shadow-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#09090B] bg-[#F7F7F5] px-5 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#059669]">
              Guardrails & Economics
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#09090B]">
              Policy Settings
            </h2>
          </div>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close Policy Settings"
            className="min-h-11 min-w-11 border border-[#09090B] bg-white"
          >
            <X className="mx-auto" size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="border border-zinc-200 bg-white p-4">
            <label htmlFor="policy-workspace-name" className="block text-sm font-medium text-[#09090B]">
              Workspace / Company Name
              <input
                id="policy-workspace-name"
                type="text"
                maxLength={60}
                value={draft.workspaceName}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    workspaceName: event.target.value,
                  }))
                }
                placeholder="e.g. Acme SaaS"
                className="mt-2 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <p className="mt-1.5 text-[11px] text-zinc-600">
              Shown in your Account menu and printable Executive Brief header.
            </p>

            <div className="mt-4 border-t border-zinc-200 pt-4">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="policy-prior-rate" className="inline-flex items-center text-sm font-medium text-[#09090B]">
                  Expected Org Churn %
                  <HelpPopover
                    label="Expected Org Churn Rate"
                    text="Applies a prior-odds intercept shift so predictions reflect your business's real churn base rate (e.g., 4–8% for SaaS/fintech instead of Telco's ~26.5%). Leave blank to use the training base rate."
                  />
                </label>
                {draft.expectedChurnRatePct !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        expectedChurnRatePct: null,
                      }))
                    }
                    className="text-[11px] font-medium text-zinc-600 hover:underline"
                  >
                    Use training base
                  </button>
                )}
              </div>
              <input
                id="policy-prior-rate"
                type="number"
                min={0.5}
                max={60}
                step={0.5}
                value={draft.expectedChurnRatePct ?? ''}
                placeholder="Blank = model baseline (~26.5%)"
                onChange={(event) => {
                  const raw = event.target.value
                  setDraft((current) => ({
                    ...current,
                    expectedChurnRatePct: raw === '' ? null : Number(raw),
                  }))
                }}
                className="mt-2 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-sm tabular-nums"
              />
              <p className="mt-1.5 text-[11px] text-zinc-600">
                Accounts flagged with a mapped <code>billing_issue</code> route to
                Involuntary / Dunning Recovery instead of loyalty discounts.
              </p>
            </div>
          </div>

          <div className="border border-[#09090B] bg-white p-4">
            <label htmlFor="policy-max-discount" className="flex items-center justify-between text-sm font-medium text-[#09090B]">
              <span>Max Discount Cap (%)</span>
              <span className="font-mono tabular-nums text-[#059669]">
                {draft.maxDiscountPct}%
              </span>
            </label>
            <input
              id="policy-max-discount"
              type="range"
              min={0}
              max={40}
              step={1}
              value={draft.maxDiscountPct}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  maxDiscountPct: Number(event.target.value),
                }))
              }
              className="mt-3 w-full accent-[#059669]"
            />

            <label htmlFor="policy-discount-months" className="mt-5 flex items-center justify-between text-sm font-medium text-[#09090B]">
              <span>Discount Duration (months)</span>
              <span className="font-mono tabular-nums text-[#059669]">
                {draft.discountDurationMonths} mo
              </span>
            </label>
            <input
              id="policy-discount-months"
              type="range"
              min={1}
              max={12}
              step={1}
              value={draft.discountDurationMonths}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  discountDurationMonths: Number(event.target.value),
                }))
              }
              className="mt-3 w-full accent-[#059669]"
            />

            <label htmlFor="policy-concierge-cost" className="mt-5 block text-sm font-medium text-[#09090B]">
              Concierge Support Cost ($)
              <input
                id="policy-concierge-cost"
                type="number"
                min={0}
                max={200}
                value={draft.conciergeCost}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    conciergeCost: Number(event.target.value),
                  }))
                }
                className="mt-2 w-full border border-zinc-300 bg-white px-3 py-2 font-mono text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="border border-[#09090B] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="policy-gross-margin" className="inline-flex items-center text-sm font-medium text-[#09090B]">
                <span>Gross Margin (%)</span>
                <HelpPopover
                  label="Gross Margin"
                  text="Setting e.g. 80% converts raw revenue saved into true gross-profit saved after cost of goods sold."
                />
              </label>
              <span className="font-mono text-sm tabular-nums text-[#059669]">
                {draft.grossMarginPct}%
              </span>
            </div>
            <input
              id="policy-gross-margin"
              type="range"
              min={10}
              max={100}
              step={5}
              value={draft.grossMarginPct}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  grossMarginPct: Number(event.target.value),
                }))
              }
              className="mt-2 w-full accent-[#059669]"
            />
          </div>

          <div className="border border-[#09090B] bg-white p-4">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
              Assumed Save Rates
            </h3>
            <div className="mt-3 space-y-4">
              {([
                ['concierge', 'Concierge Support'],
                ['discount', 'Loyalty Discount'],
                ['onboarding', 'Onboarding Guide'],
              ] as const).map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={`policy-save-${key}`} className="flex items-center justify-between text-sm text-[#09090B]">
                    <span>{label}</span>
                    <span className="font-mono tabular-nums text-zinc-700">
                      {Math.round(draft.assumedSaveRates[key] * 100)}%
                    </span>
                  </label>
                  <input
                    id={`policy-save-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(draft.assumedSaveRates[key] * 100)}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        assumedSaveRates: {
                          ...current.assumedSaveRates,
                          [key]: Number(event.target.value) / 100,
                        },
                      }))
                    }
                    className="mt-2 w-full accent-[#059669]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#09090B] bg-white p-4">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
              Outreach Guardrails
            </h3>
            <label className="mt-3 flex min-h-11 items-center gap-3 text-sm text-[#09090B]">
              <input
                type="checkbox"
                checked={draft.blockRefundPromises}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    blockRefundPromises: event.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#059669]"
              />
              Block refund / money-back promises
            </label>
            <label htmlFor="policy-banned-phrases" className="mt-4 block text-sm font-medium text-[#09090B]">
              Banned phrases (comma-separated)
              <textarea
                id="policy-banned-phrases"
                value={draft.bannedPhrases}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    bannedPhrases: event.target.value,
                  }))
                }
                placeholder="e.g. guaranteed savings, lifetime free, cancel fee waived"
                className="mt-2 h-24 w-full border border-zinc-300 bg-white p-3 text-sm"
              />
            </label>
          </div>
        </div>

        <footer className="sticky bottom-0 flex gap-3 border-t border-[#09090B] bg-[#F7F7F5] p-4">
          <button
            type="button"
            onClick={() => setDraft(DEFAULT_POLICY_SETTINGS)}
            className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#09090B] bg-white px-4 text-sm font-semibold text-[#09090B]"
          >
            <RotateCcw size={15} aria-hidden="true" /> Reset
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 bg-[#09090B] px-4 text-sm font-semibold text-white transition hover:bg-[#059669] disabled:opacity-50"
          >
            <Save size={15} aria-hidden="true" />
            {saving ? 'Saving…' : 'Save Policy'}
          </button>
        </footer>
      </aside>
    </div>
  )
}

export function PolicySettingsDrawer({
  open,
  settings,
  onSave,
  onClose,
}: {
  open: boolean
  settings: PolicySettings
  onSave: (settings: PolicySettings) => Promise<void>
  onClose: () => void
}) {
  if (!open) return null
  return (
    <PolicySettingsBody
      initialSettings={settings}
      onSave={onSave}
      onClose={onClose}
    />
  )
}
