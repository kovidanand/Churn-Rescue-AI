import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  MailCheck,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { API_BASE_URL } from '../services/api'
import { BrandLogo } from './BrandLogo'

type LandingPageProps = {
  onLaunch: () => void
  onMetrics: () => void
}

const metrics = [
  ['0.8351', 'ROC-AUC', 'Calibrated Logistic Regression'],
  ['4-Segment', 'Router', 'Profit-Aware Offer Allocation'],
  ['100%', 'Guardrailed', 'Zero Unauthorized Discounts'],
  ['Human', 'In the Loop', 'Approve Before Sending'],
]

export function LandingPage({ onLaunch, onMetrics }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <header className="border-b border-slate-200/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <BrandLogo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#how-it-works" className="hover:text-slate-950">How It Works</a>
            <a href="#architecture" className="hover:text-slate-950">Architecture</a>
            <a href="https://github.com/kovidanand/Churn-Rescue-AI" target="_blank" rel="noreferrer" className="hover:text-slate-950">GitHub</a>
          </nav>
          <button onClick={onLaunch} className="rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800">
            Launch Dashboard <ArrowRight className="ml-1 inline h-4 w-4" />
          </button>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-7xl px-6 pb-20 pt-24 text-center lg:pt-32">
          <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            AI Product Portfolio • Profit-Aware Retention
          </span>
          <h1 className="mx-auto mt-7 max-w-4xl text-5xl font-bold leading-[1.05] tracking-tight md:text-7xl">
            Stop Customer Churn
            <span className="block text-[#10B981]">Without Burning Margin.</span>
          </h1>
          <p className="mx-auto mt-7 max-w-3xl text-lg leading-8 text-slate-600">
            Predict high-risk subscribers with calibrated ML, allocate retention budgets only to persuadable customers,
            and draft guardrail-verified AI outreach—with humans in control.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button onClick={onLaunch} className="rounded-lg bg-[#0F172A] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-slate-200 transition hover:-translate-y-0.5">
              Open Live Dashboard <ArrowRight className="ml-1 inline h-4 w-4" />
            </button>
            <button onClick={onMetrics} className="rounded-lg border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50">
              View Model Metrics
            </button>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-[#F8FAFC]">
          <div className="mx-auto grid max-w-7xl gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map(([value, label, detail]) => (
              <article key={label} className="bg-white px-6 py-7">
                <p className="text-2xl font-bold text-[#0F172A]">{value}</p>
                <p className="mt-1 text-sm font-semibold text-[#10B981]">{label}</p>
                <p className="mt-2 text-xs leading-5 text-slate-500">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-24">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-[#10B981]">How Company Data Connects</p>
            <h2 className="mt-3 text-4xl font-bold tracking-tight">From customer signal to approved action.</h2>
          </div>
          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 p-7">
              <Database className="h-6 w-6 text-[#10B981]" />
              <h3 className="mt-5 text-lg font-semibold">1. Connect Data Sources</h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">Unify billing, CRM, support, and import signals into one customer-level feature set.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {['Stripe / Billing', 'HubSpot / CRM', 'Zendesk / Support', 'CSV Import'].map((item) => (
                  <span key={item} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600">{item}</span>
                ))}
              </div>
              <p className="mt-5 text-xs text-slate-400">Live demo runs on 7,032 Telco subscription records.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 p-7">
              <TrendingUp className="h-6 w-6 text-[#10B981]" />
              <h3 className="mt-5 text-lg font-semibold">2. Profit-Aware Offer Routing</h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">The engine avoids wasting discounts on “Sure Things” and “Lost Causes,” routing only profitable, persuadable customers.</p>
              <div className="mt-5 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-600">
                Expected savings − offer cost = net expected profit
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 p-7">
              <MailCheck className="h-6 w-6 text-[#10B981]" />
              <h3 className="mt-5 text-lg font-semibold">3. Guardrail-Checked AI Outreach</h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">Gemini drafts tailored emails from approved risk reasons, then regex policy checks verify discount and refund language.</p>
              <div className="mt-5 flex items-center gap-2 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Human approval before sending
              </div>
            </article>
          </div>
        </section>

        <section id="architecture" className="border-y border-slate-200 bg-[#0F172A] py-20 text-white">
          <div className="mx-auto max-w-7xl px-6">
            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">Product Architecture</p>
                <h2 className="mt-3 text-4xl font-bold tracking-tight">Calibrated ML meets accountable operations.</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {['React + TypeScript', 'FastAPI + Pydantic', 'sklearn Model Artifacts', 'Gemini + Guardrails', 'Firebase Hosting', 'Firestore / Local Fallback'].map((item) => (
                  <span key={item} className="rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm text-slate-200">{item}</span>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>Built by Kovid Anand • ChurnRescue AI</span>
          <div className="flex gap-5">
            <a href="https://github.com/kovidanand/Churn-Rescue-AI" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-slate-950"><Code2 className="h-4 w-4" /> GitHub</a>
            <a href={`${API_BASE_URL}/api/health`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-slate-950"><ShieldCheck className="h-4 w-4" /> Live API Health</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
