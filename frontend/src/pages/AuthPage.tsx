import {
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AppFooter } from '../components/AppFooter'
import { BrandLogo } from '../components/BrandLogo'
import { useAuth } from '../context/authUtils'

type AuthPageProps = {
  mode: 'signin' | 'signup'
}

export function AuthPage({ mode }: AuthPageProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const isSignUp = mode === 'signup'
  const destination =
    (location.state as { from?: string } | null)?.from ?? '/app'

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
      navigate(destination, { replace: true })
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
      navigate(destination, { replace: true })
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

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F5]">
      <main id="main-content" className="grid flex-1 lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-[#0F172A] p-12 text-white lg:flex">
        <BrandLogo className="[&>span]:!text-white [&>span>span]:!text-[#10B981]" />
        <div className="max-w-lg">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">ChurnGuard</p>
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
        <div className="w-full max-w-md border border-[#18181B] bg-white p-7 sm:p-9">
          <div className="mb-8 lg:hidden"><BrandLogo /></div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#059669]">Workspace Access</p>
          <h2 className="mt-3 text-2xl font-semibold text-[#09090B]">
            {isSignUp ? 'Create your account' : 'Welcome back'}
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            {isSignUp ? 'Start exploring profit-aware retention.' : 'Sign in to your retention workspace.'}
          </p>

          <button onClick={handleGoogle} disabled={busy} className="mt-7 flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
              <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.3c1.9-1.8 2.9-4.4 2.9-7.3Z"/>
              <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2.1 1-3.4 1a5.9 5.9 0 0 1-5.6-4.1H3v2.6A10 10 0 0 0 12 22Z"/>
              <path fill="#FBBC05" d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3a10 10 0 0 0 0 9.1L6.4 14Z"/>
              <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.5l3.4 2.6A5.9 5.9 0 0 1 12 5.9Z"/>
            </svg>
            Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-zinc-600">
            <span className="h-px flex-1 bg-slate-200" />or continue with email<span className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <label className="block text-sm font-medium text-slate-800">Full name
                <input required value={name} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(auth.error)} aria-describedby={auth.error ? 'auth-error' : undefined} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-600" />
              </label>
            )}
            <label className="block text-sm font-medium text-slate-800">Email
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={Boolean(auth.error)} aria-describedby={auth.error ? 'auth-error' : undefined} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-600" />
            </label>
            <label className="block text-sm font-medium text-slate-800">Password
              <div className="relative mt-1.5">
                <input required minLength={6} type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={Boolean(auth.error)} aria-describedby={auth.error ? 'auth-error' : undefined} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-10 outline-none focus:border-emerald-600" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2 top-1.5 flex h-8 w-8 items-center justify-center text-zinc-600" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {!isSignUp && (
              <div className="flex items-center justify-between text-xs">
                <button type="button" onClick={handleReset} disabled={!email || cooldown > 0} className="font-medium text-emerald-700 disabled:text-zinc-500">
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Forgot password?'}
                </button>
                {resetSent && <span className="text-emerald-700">Reset email sent.</span>}
              </div>
            )}

            {auth.error && <p id="auth-error" role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{auth.error}</p>}

            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
              {busy ? <LoaderCircle size={17} className="animate-spin" /> : null}
              {isSignUp ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-600">
            {isSignUp ? 'Already have an account?' : 'New to ChurnGuard?'}{' '}
            <Link to={isSignUp ? '/signin' : '/signup'} className="font-semibold text-emerald-700">
              {isSignUp ? 'Sign in' : 'Create account'}
            </Link>
          </p>
        </div>
      </section>
      </main>
      <AppFooter compact />
    </div>
  )
}
