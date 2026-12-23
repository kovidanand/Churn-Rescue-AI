import { Code2 } from 'lucide-react'
import { useState } from 'react'
import { LegalTrustModal, type LegalTab } from './LegalTrustModal'

export function AppFooter({ compact = false }: { compact?: boolean }) {
  const [legalOpen, setLegalOpen] = useState(false)
  const [legalTab, setLegalTab] = useState<LegalTab>('security')

  const openLegal = (tab: LegalTab) => {
    setLegalTab(tab)
    setLegalOpen(true)
  }

  return (
    <>
      <footer className="print-hide border-t border-zinc-200 bg-white">
        <div
          className={`mx-auto flex max-w-[1440px] flex-col gap-3 px-4 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between md:px-6 ${
            compact ? 'py-4' : 'py-5'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-[#09090B]">
              ChurnGuard · Profit-Aware Retention Engine
            </span>
            <span className="text-zinc-500" aria-hidden="true">
              |
            </span>
            <span>USD projections · Not financial advice</span>
          </div>
          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => openLegal('security')}
              className="whitespace-nowrap hover:text-[#09090B] hover:underline"
            >
              Security
            </button>
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="whitespace-nowrap hover:text-[#09090B] hover:underline"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="whitespace-nowrap hover:text-[#09090B] hover:underline"
            >
              Terms
            </button>
            <a
              href="https://github.com/kovidanand/Churn-Rescue-AI"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap hover:text-[#09090B] hover:underline"
            >
              <Code2 size={13} aria-hidden="true" />
              GitHub
            </a>
          </nav>
        </div>
      </footer>
      <LegalTrustModal
        open={legalOpen}
        initialTab={legalTab}
        onClose={() => setLegalOpen(false)}
      />
    </>
  )
}
