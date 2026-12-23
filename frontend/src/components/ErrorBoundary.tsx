import { Component, type ErrorInfo, type ReactNode } from 'react'
import { BrandLogo } from './BrandLogo'

interface State {
  hasError: boolean
  errorId: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, errorId: '' }

  static getDerivedStateFromError(): State {
    return {
      hasError: true,
      errorId: `CG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ChurnGuard runtime error:', error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-5 py-12 text-[#09090B]">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8">
          <BrandLogo />
          <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.2em] text-[#B91C1C]">
            Runtime Recovery
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Something interrupted this view.
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Your saved workspace data and policy settings remain safe. Reload the
            workspace to resume cleanly.
          </p>
          <p className="mt-4 rounded-md border border-zinc-200 bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-zinc-600">
            Reference: {this.state.errorId}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 min-h-10 w-full rounded-md bg-[#09090B] px-4 text-sm font-semibold text-white transition hover:bg-[#059669]"
          >
            Reload Workspace
          </button>
        </div>
      </main>
    )
  }
}
