import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'

type AuthPageProps = {
  mode: 'signin' | 'signup'
}

export function AuthPage({ mode }: AuthPageProps) {
  const navigate = useNavigate()
  const auth = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const isSignUp = mode === 'signup'

  useEffect(() => {
    if (!cooldown) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      if (isSignUp) await auth.signUpWithEmail(name, email, password)
      else await auth.signInWithEmail(email, password)
      navigate('/app')
    } catch {
      // AuthContext exposes the friendly inline message.
    } finally {
      setBusy(false)
    }
  }

  const handleGoogle = async () => {
    setBusy(true)
    try {
      await auth.signInWithGoogle()
      navigate('/app')
    } catch {
      // AuthContext exposes the friendly inline message.
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async () => {
    if (!email || cooldown) return
    setBusy(true)
    try {
      await auth.resetPassword(email)
      setResetSent(true)
      setCooldown(60)
    } catch {
      // AuthContext exposes the friendly inline message.
    } finally {
      setBusy(false)
    }
  }

  const guestDemo = () => {
    auth.enterGuestDemo()
    navigate('/app')
  }

  return (
    <main className="grid min-h-screen bg-[#F8FAFC] lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-[#0F172A] p-12 text-white lg:flex">
        <BrandLogo className="[&>span]:!text-white [&>span>span]:!text-[#10B981]" />
        <div className="max-w-lg">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">ChurnRescue AI</p>
          <h1 className="mt-4 text-5xl font-semibold leading-tight">
            Retention decisions backed by unit economics, not guesswork.
          </h1>
          <div className="mt-10 space-y-4">
            {[
              'Calibrated churn probability, not opaque LLM scoring',
              'Budget allocation based on net expected profit',
              'Human approval with deterministic policy guardrails',
            ].map((item) => (
              <p key={item} className="flex items-start gap-3 text-sm text-slate-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                {item}
              </p>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500">Built for accountable retention operations.</p>
      </aside>

      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="mb-8 lg:hidden"><BrandLogo /></div>
          <h2 className="text-2xl font-semibold text-[#0F172A]">
            {isSignUp ? 'Create your account' : 'Welcome back'}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {isSignUp ? 'Start exploring profit-aware retention.' : 'Sign in to your retention workspace.'}
          </p>

          <button onClick={handleGoogle} disabled={busy} className="mt-7 flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
              <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.3c1.9-1.8 2.9-4.4 2.9-7.3Z"/>
              <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2.1 1-3.4 1a5.9 5.9 0 0 1-5.6-4.1H3v2.6A10 10 0 0 0 12 22Z"/>
              <path fill="#FBBC05" d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3a10 10 0 0 0 0 9.1L6.4 14Z"/>
              <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.5l3.4 2.6A5.9 5.9 0 0 1 12 5.9Z"/>
            </svg>
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />or continue with email<span className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <label className="block text-sm font-medium text-slate-700">Full name
                <input required value={name} onChange={(event) => setName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-500" />
              </label>
            )}
            <label className="block text-sm font-medium text-slate-700">Email
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-500" />
            </label>
            <label className="block text-sm font-medium text-slate-700">Password
              <div className="relative mt-1.5">
                <input required minLength={6} type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-10 outline-none focus:border-emerald-500" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-2.5 text-slate-400" aria-label="Toggle password visibility">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {!isSignUp && (
              <div className="flex items-center justify-between text-xs">
                <button type="button" onClick={handleReset} disabled={!email || cooldown > 0} className="font-medium text-emerald-700 disabled:text-slate-400">
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Forgot password?'}
                </button>
                {resetSent && <span className="text-emerald-700">Reset email sent.</span>}
              </div>
            )}

            {auth.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{auth.error}</p>}

            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
              {busy ? <LoaderCircle size={17} className="animate-spin" /> : null}
              {isSignUp ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {isSignUp ? 'Already have an account?' : 'New to ChurnRescue AI?'}{' '}
            <Link to={isSignUp ? '/signin' : '/signup'} className="font-semibold text-emerald-700">
              {isSignUp ? 'Sign in' : 'Create account'}
            </Link>
          </p>
          <button onClick={guestDemo} className="mt-6 flex w-full items-center justify-center gap-1 border-t border-slate-200 pt-5 text-sm font-semibold text-[#0F172A]">
            Just exploring? Continue in Guest Demo Mode <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </main>
  )
}
