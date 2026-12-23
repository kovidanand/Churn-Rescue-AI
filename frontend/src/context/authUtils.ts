import type { User } from 'firebase/auth'
import { createContext, useContext } from 'react'

export type AuthContextValue = {
  user: User | null
  loading: boolean
  error: string
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  logout: () => Promise<void>
  clearError: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function authErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : ''
  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'An account with this email already exists.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/weak-password': 'Use at least 6 characters for your password.',
    'auth/popup-closed-by-user': 'Google sign-in was closed before completion.',
    'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
  }
  return messages[code] ?? 'Authentication failed. Please try again.'
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
