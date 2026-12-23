import { CircleHelp } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

export function HelpPopover({
  label,
  text,
}: {
  label: string
  text: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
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

  return (
    <span ref={root} className="relative inline-flex items-center align-middle">
      <button
        ref={trigger}
        type="button"
        aria-label={`Explain ${label}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
        className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-200/70 hover:text-[#09090B]"
      >
        <CircleHelp size={13} aria-hidden="true" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute left-1/2 top-7 z-40 w-64 -translate-x-1/2 rounded-md border border-zinc-200 bg-white p-3 text-left text-xs font-normal leading-5 text-zinc-700 shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  )
}
