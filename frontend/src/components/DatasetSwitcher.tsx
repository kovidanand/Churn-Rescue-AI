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
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-2 border border-[#09090B] bg-white px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#09090B]"
      >
        {activeName} · {activeRows.toLocaleString()} <ChevronDown size={13} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-40 w-64 border border-[#09090B] bg-white p-2 shadow-xl"
        >
          {([
            ['telco', 'Telco', '7,032'],
            ['saas', 'B2B SaaS', '50'],
            ['fintech', 'Fintech', '50'],
          ] as const).map(([choice, label, count]) => (
            <button
              key={choice}
              role="menuitem"
              onClick={() => choose(choice)}
              className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#09090B]"
            >
              {label} <span className="font-mono text-xs text-zinc-500">{count}</span>
            </button>
          ))}
          <button
            role="menuitem"
            onClick={() => choose('connect')}
            className="mt-1 flex min-h-11 w-full items-center gap-2 border-t border-zinc-200 px-3 pt-3 text-left text-sm font-semibold hover:bg-zinc-100"
          >
            <Database size={15} /> + Connect Data
          </button>
        </div>
      )}
    </div>
  )
}
