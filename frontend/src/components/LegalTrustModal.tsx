import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export type LegalTab = 'security' | 'privacy' | 'terms'

function LegalTrustDialog({
  initialTab,
  onClose,
}: {
  initialTab: LegalTab
  onClose: () => void
}) {
  const [tab, setTab] = useState<LegalTab>(initialTab)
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Security, Privacy and Terms"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#09090B]/50 p-4"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-zinc-200 bg-white text-[#09090B] shadow-xl">
        <header className="sticky top-0 flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-4">
          <h2 className="text-base font-semibold">Trust, Security & Terms</h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close Security, Privacy and Terms"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 hover:bg-zinc-50"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div role="tablist" aria-label="Legal sections" className="flex border-b border-zinc-200 px-5">
          {([
            ['security', 'Security & Data'],
            ['privacy', 'Privacy Policy'],
            ['terms', 'Terms of Use'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`border-b-2 px-3 py-3 text-xs font-medium whitespace-nowrap ${
                tab === id
                  ? 'border-[#059669] text-[#059669]'
                  : 'border-transparent text-zinc-600 hover:text-[#09090B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-4 p-6 text-sm leading-6 text-zinc-700">
          {tab === 'security' && (
            <>
              <p className="font-semibold text-[#09090B]">
                Built for privacy-first retention analysis.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Browser-only CSV/JSON scoring:</strong> Uploaded customer
                  files are parsed and scored directly inside your browser session
                  and are not sent to third-party servers.
                </li>
                <li>
                  <strong>Memory-only HTTPS credentials:</strong> Optional
                  read-only API keys or Bearer tokens entered in Connect Data stay
                  strictly in browser memory and are never written to Firestore or
                  localStorage.
                </li>
                <li>
                  <strong>Private SQL bridge guidance:</strong> ChurnGuard never
                  asks for raw database passwords or opens direct TCP database
                  connections from the browser.
                </li>
                <li>
                  <strong>Per-user Firestore isolation:</strong> Security rules
                  enforce strict <code>request.auth.uid == uid</code> access under{' '}
                  <code>users/{'{uid}'}/</code>.
                </li>
                <li>
                  <strong>Human-in-the-loop outreach:</strong> No retention emails
                  are ever auto-sent. Every draft passes policy guardrails and
                  requires explicit human review.
                </li>
              </ul>
            </>
          )}
          {tab === 'privacy' && (
            <>
              <p className="font-semibold text-[#09090B]">
                Plain-English privacy summary
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Account data:</strong> Firebase Authentication stores
                  your email address, display name (if provided), and unique user
                  ID solely to secure workspace access.
                </li>
                <li>
                  <strong>Workspace records:</strong> Saved policy settings,
                  source metadata (never raw CSV rows), and approved/dismissed
                  campaign logs are stored privately under your user ID in
                  Firestore.
                </li>
                <li>
                  <strong>Browser preferences:</strong> Dismissed onboarding
                  prompts and offline fallback caches stay in your browser&apos;s
                  localStorage.
                </li>
                <li>
                  <strong>Deletion:</strong> You may clear local preferences at
                  any time via your browser settings or delete your workspace
                  records and Firebase Auth account from your project console.
                </li>
              </ul>
            </>
          )}
          {tab === 'terms' && (
            <>
              <p className="font-semibold text-[#09090B]">
                Decision-support disclaimer
              </p>
              <p>
                ChurnGuard provides predictive churn probabilities, offer
                simulations, and retention ROI estimates solely for decision
                support. All figures are displayed in USD projections and do not
                constitute guaranteed financial outcomes, causal lift guarantees,
                or financial advice.
              </p>
              <p>
                You are responsible for verifying offer eligibility, pricing caps,
                and compliance with your organization&apos;s customer agreements
                before sending any drafted outreach message.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

export function LegalTrustModal({
  open,
  initialTab = 'security',
  onClose,
}: {
  open: boolean
  initialTab?: LegalTab
  onClose: () => void
}) {
  if (!open) return null
  return <LegalTrustDialog initialTab={initialTab} onClose={onClose} />
}
