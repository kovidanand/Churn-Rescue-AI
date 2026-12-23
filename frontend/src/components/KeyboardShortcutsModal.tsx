import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'

function ShortcutsBody({
  isMac,
  onClose,
}: {
  isMac: boolean
  onClose: () => void
}) {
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

  const mod = isMac ? '⌘' : 'Ctrl'
  const rows: Array<[string, string]> = [
    [`${mod} K`, 'Open Command Palette'],
    ['Esc', 'Close active dialog, drawer, or menu'],
    ['Tab / Shift + Tab', 'Move focus between controls'],
    ['Enter / Space', 'Activate focused button or tab'],
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#09090B]/50 p-4"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="w-full max-w-md rounded-lg border border-zinc-200 bg-white text-[#09090B] shadow-xl">
        <header className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <h2 className="text-base font-semibold">Keyboard Shortcuts</h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close Keyboard Shortcuts"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 hover:bg-zinc-50"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="divide-y divide-zinc-200 p-4">
          {rows.map(([keys, desc]) => (
            <div key={keys} className="flex items-center justify-between gap-4 py-3 text-sm">
              <span className="text-zinc-700">{desc}</span>
              <kbd className="whitespace-nowrap rounded border border-zinc-200 bg-[#F7F7F5] px-2 py-1 font-mono text-xs font-medium text-[#09090B]">
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export function KeyboardShortcutsModal({
  open,
  isMac,
  onClose,
}: {
  open: boolean
  isMac: boolean
  onClose: () => void
}) {
  if (!open) return null
  return <ShortcutsBody isMac={isMac} onClose={onClose} />
}
