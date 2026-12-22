import { Navigate, Route, Routes } from 'react-router-dom'
import { DashboardShell } from './components/DashboardShell'
import { useAuth } from './context/AuthContext'
import { AuthPage } from './pages/AuthPage'
import { LandingPage } from './pages/LandingPage'

function ProtectedDashboard() {
  const { user, isGuestDemo, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-500" />
      </div>
    )
  }
  return user || isGuestDemo ? <DashboardShell /> : <Navigate to="/signin" replace />
}

function PublicAuth({ mode }: { mode: 'signin' | 'signup' }) {
  const { user, isGuestDemo, loading } = useAuth()
  if (loading) return null
  if (user || isGuestDemo) return <Navigate to="/app" replace />
  return <AuthPage mode={mode} />
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/signin" element={<PublicAuth mode="signin" />} />
      <Route path="/signup" element={<PublicAuth mode="signup" />} />
      <Route path="/app" element={<ProtectedDashboard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
