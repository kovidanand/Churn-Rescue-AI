import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export type CommandAction =
  | 'roi'
  | 'queue'
  | 'evaluation'
  | 'connect'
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
  { id: 'telco', label: 'Switch to Telco', hint: 'Dataset' },
  { id: 'saas', label: 'Switch to B2B SaaS', hint: 'Dataset' },
  { id: 'fintech', label: 'Switch to Fintech', hint: 'Dataset' },
  { id: 'high-risk', label: 'Filter high-risk customers', hint: 'Queue' },
  { id: 'export-queue', label: 'Export Queue CSV', hint: 'Export' },
  { id: 'export-history', label: 'Export History CSV', hint: 'Export' },
  { id: 'sign-out', label: 'Sign out', hint: 'Account' },
]

export function CommandPalette({
  open,
  onClose,
  onAction,
}: {
  open: boolean
  onClose: () => void
  onAction: (action: CommandAction) => void
}) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      window.setTimeout(() => input.current?.focus(), 0)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open, onClose])

  if (!open) return null
  const filtered = commands.filter((command) =>
    command.label.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-[60] flex items-start justify-center bg-[#09090B]/50 p-4 pt-[12vh]"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-xl border border-[#09090B] bg-[#F7F7F5] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[#09090B] px-4">
          <Search size={18} />
          <input
            ref={input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search commands"
            placeholder="Search commands…"
            className="min-h-14 flex-1 bg-transparent text-sm outline-none"
          />
          <button onClick={onClose} aria-label="Close command palette" className="min-h-11 min-w-11">
            <X size={18} />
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
              className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-white focus-visible:outline-2 focus-visible:outline-[#09090B]"
            >
              {command.label}
              <span className="font-mono text-[10px] uppercase text-zinc-500">{command.hint}</span>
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
