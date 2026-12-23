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
    <span ref={root} className="relative inline-flex">
      <button
        ref={trigger}
        type="button"
        aria-label={`Explain ${label}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center text-zinc-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#09090B]"
      >
        <CircleHelp size={15} />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute left-1/2 top-10 z-30 w-64 -translate-x-1/2 border border-[#09090B] bg-white p-3 text-left text-xs leading-5 text-zinc-700 shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  )
}
