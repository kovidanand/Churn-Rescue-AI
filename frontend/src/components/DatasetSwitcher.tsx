import { ChevronDown, Database } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export type DatasetChoice = 'telco' | 'saas' | 'fintech' | 'connect'

export function DatasetSwitcher({
  activeName,
  activeRows,
  onChoose,
}: {
  activeName: string
  activeRows: number
  onChoose: (choice: DatasetChoice) => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', close)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', close)
      window.removeEventListener('pointerdown', outside)
    }
  }, [open])

  const choose = (choice: DatasetChoice) => {
    setOpen(false)
    onChoose(choice)
  }

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Switch dataset, currently ${activeName} with ${activeRows.toLocaleString()} rows`}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-9 max-w-[165px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-[#09090B] hover:border-zinc-300 hover:bg-zinc-50 sm:max-w-none sm:px-3"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" aria-hidden="true" />
        <span className="truncate">{activeName}</span>
        <span className="font-mono text-[11px] tabular-nums text-zinc-600">
          · {activeRows.toLocaleString()}
        </span>
        <ChevronDown size={13} className="shrink-0 text-zinc-500" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-11 z-40 w-60 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg md:left-0"
        >
          <p className="px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Datasets
          </p>
          {([
            ['telco', 'Telco', '7,032'],
            ['saas', 'B2B SaaS', '50'],
            ['fintech', 'Fintech', '50'],
          ] as const).map(([choice, label, count]) => (
            <button
              key={choice}
              role="menuitem"
              onClick={() => choose(choice)}
              className="flex min-h-10 w-full items-center justify-between rounded-md px-2.5 text-left text-sm text-[#09090B] hover:bg-zinc-100"
            >
              <span>{label}</span>
              <span className="font-mono text-xs tabular-nums text-zinc-600">{count}</span>
            </button>
          ))}
          <button
            role="menuitem"
            onClick={() => choose('connect')}
            className="mt-1 flex min-h-10 w-full items-center gap-2 border-t border-zinc-200 px-2.5 pt-2 text-left text-sm font-medium text-[#09090B] hover:bg-zinc-100"
          >
            <Database size={14} aria-hidden="true" /> Connect Data…
          </button>
        </div>
      )}
    </div>
  )
}
