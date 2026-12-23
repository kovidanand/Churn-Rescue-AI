import { ArrowRight, Check, Code2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { useAuth } from '../context/authUtils'

const matrixRows = [
 ['Concierge Support', '$10', '35%'],
 ['15% Loyalty Cap', '15% × 3 mo', '45%'],
 ['$0 Onboarding', '$0', '20%'],
 ['Protect Margin / No Offer', '$0', '0%'],
] as const

export function LandingPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [budget, setBudget] = useState(2000)
  const calculator = useMemo(() => {
    const blanketWaste = budget * 0.22
    const netRetained = budget * 0.68
    return {
      blanketWaste,
      netRetained,
      marginSaved: netRetained - blanketWaste,
    }
  }, [budget])
  const money = (value: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value)

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F7F7F5] text-[#09090B] architectural-grid">
      <a
        href="#main-content"
        className="sr-only z-[80] border border-[#09090B] bg-white px-4 py-3 text-sm font-semibold text-[#09090B] focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <header className="border-b border-[#18181B] bg-[#F7F7F5]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-4 sm:px-5 lg:px-8">
          <div className="flex items-center gap-5">
            <Link to="/" aria-label="ChurnGuard home"><BrandLogo /></Link>
            <span className="hidden border-l border-zinc-300 pl-5 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600 sm:block">
              MODEL: LOG-REG 0.8351 AUC
            </span>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <Link to="/signin" className="text-sm font-semibold hover:underline">Sign In</Link>
            <button onClick={() => navigate(user ? '/app' : '/signup')} className="min-h-11 rounded-none bg-[#09090B] px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#059669] sm:px-5 sm:py-3">
              {user ? 'Open Workspace' : 'Get Started'} <ArrowRight className="ml-1 inline h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1440px] px-4 py-5 sm:px-5 lg:px-8">
        <section className="grid border border-[#18181B] bg-white lg:grid-cols-[3fr_2fr]">
          <div className="flex min-h-[420px] flex-col justify-between border-b border-[#18181B] p-6 sm:min-h-[520px] sm:p-8 lg:border-b-0 lg:border-r lg:p-12">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#059669]">Revenue Terminal / 01 / Margin Calculator</p>
            <div>
              <h1 className="max-w-4xl text-[clamp(2.25rem,7vw,7.5rem)] font-black leading-[0.9] tracking-[-0.06em]">
                Stop Paying Customers Who Were Never Leaving.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-zinc-700 sm:mt-8 md:text-lg">
                Connect raw customer data from any subscription business. ChurnGuard maps your columns,
                scores churn in the browser, and allocates retention spend only to profitable actions.
              </p>
              <button onClick={() => navigate(user ? '/app' : '/signup')} className="mt-7 min-h-12 rounded-none bg-[#09090B] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#059669] sm:mt-8 sm:py-4">
                Launch Workspace <ArrowRight className="ml-1 inline h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex min-h-[420px] flex-col bg-[#09090B] p-6 text-white sm:min-h-[520px] sm:p-8 lg:p-10">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-400">Margin Leak Calculator</p>
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
            </div>
            <div className="mt-14">
              <p className="font-mono text-xs uppercase tracking-widest text-zinc-300">Monthly Retention Budget</p>
              <p className="mt-3 font-mono text-4xl font-semibold tabular-nums sm:text-5xl">{money(budget)}</p>
              <input aria-label="Monthly retention budget" type="range" min="1000" max="10000" step="250" value={budget} onChange={(event) => setBudget(Number(event.target.value))} className="mt-8 w-full accent-[#059669]" />
              <div className="mt-10 grid gap-px bg-zinc-700">
                <div className="flex items-center justify-between gap-2 bg-[#09090B] py-4">
                  <span className="text-sm text-zinc-300">Blanket Discount Waste</span>
                  <strong className="font-mono text-lg tabular-nums text-[#F43F5E]">{money(calculator.blanketWaste)}</strong>
                </div>
                <div className="mt-6 space-y-4">
                  <div>
                    <div className="mb-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                      <span>Blanket 20% Discount Waste</span><span>{Math.round((calculator.blanketWaste / budget) * 100)}%</span>
                    </div>
                    <div className="h-2 overflow-hidden bg-zinc-800">
                      <div className="h-full bg-[#F43F5E] transition-all duration-300" style={{ width: `${Math.min(100, (calculator.blanketWaste / budget) * 100)}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                      <span>ChurnGuard 4-Segment Net Retained</span><span>{Math.round((calculator.netRetained / budget) * 100)}%</span>
                    </div>
                    <div className="h-2 overflow-hidden bg-zinc-800">
                      <div className="h-full bg-[#059669] transition-all duration-300" style={{ width: `${Math.min(100, (calculator.netRetained / budget) * 100)}%` }} />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 bg-[#09090B] py-4">
                  <span className="text-sm text-zinc-300">ChurnGuard 4-Segment Net Retained</span>
                  <strong className="font-mono text-lg tabular-nums text-[#10B981]">{money(calculator.netRetained)}</strong>
                </div>
              </div>
              <div className="mt-8 border-t border-zinc-700 pt-6">
                <p className="font-mono text-xs uppercase tracking-widest text-zinc-300">Margin Saved</p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#10B981]">{money(calculator.marginSaved)}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-5 grid border border-[#18181B] bg-white lg:grid-cols-[1.4fr_0.8fr_1fr]">
          <div className="border-b border-[#18181B] p-6 sm:p-7 lg:border-b-0 lg:border-r">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">02 / Decision Matrix</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">Four segments. One margin rule.</h2>
            <div className="mt-7 overflow-hidden border border-zinc-300">
              {matrixRows.map(([segment, cost, rate]) => (
                <div key={segment} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-zinc-200 px-3 py-3 text-sm last:border-b-0 sm:gap-4 sm:px-4">
                  <span className="font-medium">{segment}</span>
                  <span className="font-mono text-xs text-zinc-600">{cost}</span>
                  <span className="font-mono text-xs font-semibold text-[#059669]">{rate}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-b border-[#18181B] bg-[#09090B] p-6 text-white sm:p-7 lg:border-b-0 lg:border-r">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-300">03 / Policy Guardrails</p>
            <div className="mt-7 border border-zinc-700 bg-zinc-950 p-5 font-mono text-xs leading-7">
              <p className="text-zinc-300">POLICY CHECK / LIVE</p>
              <p className="mt-3 text-[#10B981]"><Check className="mr-2 inline h-4 w-4" aria-hidden="true" />Discount &lt;= 15% cap</p>
              <p className="text-[#10B981]"><Check className="mr-2 inline h-4 w-4" aria-hidden="true" />Zero refund hallucination</p>
              <p className="text-[#10B981]"><Check className="mr-2 inline h-4 w-4" aria-hidden="true" />Human sign-off required</p>
              <p className="mt-4 text-zinc-300">STATUS: APPROVED</p>
            </div>
          </div>

          <div className="p-6 sm:p-7">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-600">04 / Universal Connections</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">Bring your own customer data.</h2>
            <div className="mt-7 space-y-3 font-mono text-xs">
              {['CSV / JSON Upload', 'Google Sheets / Supabase', 'HTTPS REST API'].map((item) => (
                <div key={item} className="border border-zinc-300 px-4 py-3">{item}</div>
              ))}
              <div className="text-center text-zinc-600" aria-hidden="true">↓</div>
              <div className="bg-[#059669] px-4 py-3 font-semibold text-white">Universal Schema Mapper</div>
              <div className="text-center text-zinc-600" aria-hidden="true">↓</div>
              <div className="border border-[#18181B] px-4 py-3 font-semibold">In-Browser Model Scoring</div>
            </div>
            <p className="mt-5 text-xs leading-5 text-zinc-600">
              Optional custom training on historical labels. Zero database credentials stored.
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto mt-5 max-w-[1440px] border-t border-[#18181B] px-5 py-7 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <BrandLogo />
          <div className="flex flex-wrap gap-6 text-sm font-medium">
            <Link to="/signin" className="hover:underline">Sign In</Link>
            <Link to="/signup" className="hover:underline">Create Account</Link>
            <a href="https://github.com/kovidanand/Churn-Rescue-AI" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline"><Code2 size={15} />GitHub</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
