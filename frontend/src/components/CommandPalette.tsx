import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export type CommandAction =
  | 'roi'
  | 'queue'
  | 'evaluation'
  | 'connect'
  | 'policy-settings'
  | 'executive-brief'
  | 'shortcuts'
  | 'security'
  | 'telco'
  | 'saas'
  | 'fintech'
  | 'high-risk'
  | 'export-queue'
  | 'export-history'
  | 'sign-out'

const commands: Array<{ id: CommandAction; label: string; hint: string }> = [
  { id: 'roi', label: 'Executive ROI', hint: 'Tab' },
  { id: 'queue', label: 'Retention Queue', hint: 'Tab' },
  { id: 'evaluation', label: 'Model Evaluation', hint: 'Tab' },
  { id: 'connect', label: 'Connect Data', hint: 'Workspace' },
  { id: 'policy-settings', label: 'Policy Settings', hint: 'Guardrails' },
  { id: 'executive-brief', label: 'Executive Brief', hint: 'Print / PDF' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', hint: 'Help' },
  { id: 'security', label: 'Security & Privacy', hint: 'Trust' },
  { id: 'telco', label: 'Switch to Telco', hint: 'Dataset' },
  { id: 'saas', label: 'Switch to B2B SaaS', hint: 'Dataset' },
  { id: 'fintech', label: 'Switch to Fintech', hint: 'Dataset' },
  { id: 'high-risk', label: 'Filter high-risk customers', hint: 'Queue' },
  { id: 'export-queue', label: 'Export Queue CSV', hint: 'Export' },
  { id: 'export-history', label: 'Export History CSV', hint: 'Export' },
  { id: 'sign-out', label: 'Sign out', hint: 'Account' },
]

function CommandPaletteDialog({
  onClose,
  onAction,
}: {
  onClose: () => void
  onAction: (action: CommandAction) => void
}) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    input.current?.focus()
    return () => {
      previousFocus.current?.focus()
    }
  }, [])

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  const filtered = commands.filter((command) =>
    command.label.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-[60] flex items-start justify-center bg-[#09090B]/50 p-4 pt-[10vh]"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto border border-[#09090B] bg-[#F7F7F5] shadow-2xl">
        <div className="sticky top-0 flex items-center gap-3 border-b border-[#09090B] bg-[#F7F7F5] px-4">
          <Search size={18} aria-hidden="true" />
          <input
            ref={input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search commands"
            placeholder="Search commands…"
            className="min-h-14 flex-1 bg-transparent text-sm text-[#09090B] outline-none placeholder:text-zinc-600"
          />
          <button
            onClick={onClose}
            aria-label="Close command palette"
            className="min-h-11 min-w-11"
          >
            <X size={18} className="mx-auto" aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {filtered.map((command) => (
            <button
              key={command.id}
              onClick={() => {
                onClose()
                onAction(command.id)
              }}
              className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm text-[#09090B] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#09090B]"
            >
              <span>{command.label}</span>
              <span className="font-mono text-[10px] uppercase text-zinc-600">{command.hint}</span>
            </button>
          ))}
          {!filtered.length && (
            <p className="p-4 text-sm text-zinc-600">No matching commands.</p>
          )}
        </div>
      </div>
    </div>
  )
}

export function CommandPalette({
  open,
  onClose,
  onAction,
}: {
  open: boolean
  onClose: () => void
  onAction: (action: CommandAction) => void
}) {
  if (!open) return null
  return <CommandPaletteDialog onClose={onClose} onAction={onAction} />
}
