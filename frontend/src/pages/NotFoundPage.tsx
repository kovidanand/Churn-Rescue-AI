import { Link } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-5 py-12 text-[#09090B]">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8">
        <BrandLogo />
        <p className="mt-6 font-mono text-xs uppercase tracking-[0.22em] text-[#059669]">
          Error 404
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          This route does not exist or may have moved. Head back to your
          ChurnGuard workspace or landing page.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/app"
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-md bg-[#09090B] px-4 text-sm font-semibold text-white transition hover:bg-[#059669]"
          >
            Back to Workspace
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-md border border-zinc-300 bg-white px-4 text-sm font-semibold text-[#09090B] hover:bg-zinc-50"
          >
            Go Home
          </Link>
        </div>
      </div>
    </main>
  )
}
