import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { DashboardShell } from './components/DashboardShell'
import { useAuth } from './context/authUtils'
import { AuthPage } from './pages/AuthPage'
import { LandingPage } from './pages/LandingPage'
import { NotFoundPage } from './pages/NotFoundPage'

function ProtectedDashboard() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-500" />
      </div>
    )
  }
  return user ? (
    <DashboardShell />
  ) : (
    <Navigate
      to="/signin"
      replace
      state={{ from: `${location.pathname}${location.search}${location.hash}` }}
    />
  )
}

function PublicAuth({ mode }: { mode: 'signin' | 'signup' }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return null
  if (user) {
    const destination =
      (location.state as { from?: string } | null)?.from ?? '/app'
    return <Navigate to={destination} replace />
  }
  return <AuthPage mode={mode} />
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/signin" element={<PublicAuth mode="signin" />} />
      <Route path="/signup" element={<PublicAuth mode="signup" />} />
      <Route path="/app" element={<ProtectedDashboard />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
