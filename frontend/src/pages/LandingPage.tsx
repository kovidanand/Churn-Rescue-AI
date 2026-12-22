import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  MailCheck,
  TrendingUp,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'

const proof = [
  ['0.8351', 'ROC-AUC', 'Calibrated Logistic Regression'],
  ['7,032', 'Records', 'Telco Subscription Dataset'],
  ['4-Segment', 'Router', 'Margin-Protected Allocation'],
  ['100%', 'Guardrailed', 'Zero Unauthorized Discounts'],
]

export function LandingPage() {
  const navigate = useNavigate()
  const { user, isGuestDemo, enterGuestDemo } = useAuth()
  const signedIn = Boolean(user || isGuestDemo)
  const launchGuestDemo = () => {
    enterGuestDemo()
    navigate('/app')
  }

  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link to="/" aria-label="ChurnRescue AI home"><BrandLogo /></Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-950">Features</a>
            <a href="#how-it-works" className="hover:text-slate-950">How It Works</a>
            <a href="#architecture" className="hover:text-slate-950">Architecture</a>
            <a href="#faq" className="hover:text-slate-950">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            {signedIn ? (
              <button onClick={() => navigate('/app')} className="rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white">
                Open Dashboard <ArrowRight className="ml-1 inline h-4 w-4" />
              </button>
            ) : (
              <>
                <Link to="/signin" className="hidden text-sm font-semibold text-slate-700 sm:block">Sign In</Link>
                <Link to="/signup" className="rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white">Get Started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              Profit-Aware Retention Engine
            </span>
            <h1 className="mt-7 text-5xl font-bold leading-[1.06] tracking-tight md:text-7xl">
              Stop Customer Churn <span className="text-[#10B981]">Without Burning Margin.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600">
              Predict high-risk subscribers with calibrated ML, allocate retention budgets only to persuadable customers,
              and draft guardrail-verified outreach—with humans in control.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link to="/signup" className="rounded-lg bg-[#0F172A] px-6 py-3.5 text-center text-sm font-semibold text-white shadow-lg shadow-slate-200">
                Start Free / Sign Up <ArrowRight className="ml-1 inline h-4 w-4" />
              </Link>
              <button onClick={launchGuestDemo} className="rounded-lg border border-slate-300 px-6 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Try Live Demo (No Sign-Up) →
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 shadow-xl shadow-slate-200/60">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <div><p className="text-xs uppercase tracking-widest text-slate-400">Executive ROI Preview</p><p className="mt-1 text-sm font-semibold">Retention simulation</p></div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Live</span>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                {[
                  ['At-Risk MRR', '$82,420'],
                  ['Net Savings', '$18,640'],
                  ['ROI Multiplier', '4.8x'],
                  ['Customers Targeted', '124'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 size={17} />Policy Guardrail Passed</span>
                <span className="text-xs text-emerald-600">Approved language</span>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-[#F8FAFC]">
          <div className="mx-auto grid max-w-7xl gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {proof.map(([value, label, detail]) => (
              <article key={label} className="bg-white px-6 py-7">
                <p className="text-2xl font-bold">{value}</p><p className="mt-1 text-sm font-semibold text-[#10B981]">{label}</p><p className="mt-2 text-xs text-slate-500">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-24">
          <div className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-widest text-[#10B981]">How It Works</p><h2 className="mt-3 text-4xl font-bold tracking-tight">From customer signal to approved action.</h2></div>
          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            <FlowCard number="01" icon={<Database />} title="Connect Your Stack" text="Billing, CRM, support, and import signals feed nightly risk scoring." badges={['Stripe', 'HubSpot', 'Zendesk', 'PostgreSQL / CSV']} />
            <FlowCard number="02" icon={<TrendingUp />} title="Optimize Retention Spend" text="Four segments protect margin and focus offers on persuadable customers." badges={['Concierge', '15% Loyalty', '$0 Onboarding', 'Margin Protection']} />
            <FlowCard number="03" icon={<MailCheck />} title="Guardrailed AI Outreach" text="Gemini drafts tailored emails; deterministic checks verify policy language before approval." badges={['Gemini', 'Regex Guardrails', 'Human Approval']} />
          </div>
        </section>

        <section id="features" className="bg-[#F8FAFC] py-24">
          <div className="mx-auto max-w-7xl px-5">
            <div className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-widest text-[#10B981]">Product Capabilities</p><h2 className="mt-3 text-4xl font-bold tracking-tight">A complete retention decision system.</h2></div>
            <div className="mt-12 grid gap-5 md:grid-cols-2">
              {[
                ['Interactive Budget & Threshold Simulator', 'Explore budget and risk threshold tradeoffs in real time.'],
                ['Calibrated Tabular ML', 'Logistic Regression provides explainable, calibrated probability—not opaque LLM scoring.'],
                ['Deterministic Policy Guardrails', 'Regex checks block unauthorized discounts and refund promises.'],
                ['Human-in-the-Loop Audit Trail', 'Approved and dismissed decisions are logged for accountable operations.'],
              ].map(([title, text]) => (
                <article key={title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                  <CheckCircle2 className="h-5 w-5 text-[#10B981]" /><h3 className="mt-4 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="architecture" className="bg-[#0F172A] py-20 text-white">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-2">
            <div><p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Product Architecture</p><h2 className="mt-3 text-4xl font-bold tracking-tight">Calibrated ML meets accountable operations.</h2></div>
            <div className="grid gap-3 sm:grid-cols-2">{['React + TypeScript', 'FastAPI + Pydantic', 'sklearn Artifacts', 'Gemini + Guardrails', 'Firebase Hosting', 'Firestore / Local Fallback'].map((item) => <span key={item} className="rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm text-slate-200">{item}</span>)}</div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-7xl px-5 py-24">
          <div className="rounded-2xl bg-[#0F172A] px-7 py-12 text-center text-white md:px-12">
            <h2 className="text-3xl font-bold">Ready to protect your recurring revenue?</h2>
            <p className="mt-3 text-slate-300">Explore the live product with no account or start your workspace.</p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <button onClick={launchGuestDemo} className="rounded-lg bg-[#10B981] px-6 py-3 text-sm font-semibold text-[#0F172A]">Launch Live Demo</button>
              <Link to="/signup" className="rounded-lg border border-slate-600 px-6 py-3 text-sm font-semibold text-white">Create Account</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
          <BrandLogo />
          <div className="flex flex-wrap gap-5 text-sm text-slate-500"><Link to="/">Home</Link><Link to="/app">Dashboard</Link><Link to="/signin">Sign In</Link><Link to="/signup">Sign Up</Link><a href="https://github.com/kovidanand/Churn-Rescue-AI" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1"><Code2 size={15} />GitHub</a></div>
          <p className="text-xs text-slate-400">© 2026 Kovid Anand</p>
        </div>
      </footer>
    </div>
  )
}

function FlowCard({ number, icon, title, text, badges }: { number: string; icon: ReactNode; title: string; text: string; badges: string[] }) {
  return <article className="rounded-2xl border border-slate-200 p-7"><div className="flex items-center justify-between"><span className="text-[#10B981]">{icon}</span><span className="text-sm font-bold text-slate-300">{number}</span></div><h3 className="mt-5 text-lg font-semibold">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-600">{text}</p><div className="mt-5 flex flex-wrap gap-2">{badges.map((badge) => <span key={badge} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600">{badge}</span>)}</div></article>
}
