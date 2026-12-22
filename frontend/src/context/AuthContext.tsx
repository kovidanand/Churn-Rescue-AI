import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { auth, googleProvider } from '../services/firebase'

type AuthContextValue = {
  user: User | null
  isGuestDemo: boolean
  loading: boolean
  error: string
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  enterGuestDemo: () => void
  logout: () => Promise<void>
  clearError: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isGuestDemo, setIsGuestDemo] = useState(
    () => localStorage.getItem('churnrescue_guest') === 'true',
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth) {
      setLoading(false)
      return
    }
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setLoading(false)
    })
  }, [])

  const runAuth = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
      setIsGuestDemo(false)
      localStorage.removeItem('churnrescue_guest')
    } catch (reason) {
      setError(authErrorMessage(reason))
      throw reason
    }
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isGuestDemo,
      loading,
      error,
      signUpWithEmail: async (name, email, password) => {
        const firebaseAuth = auth
        if (!firebaseAuth) throw new Error('Firebase Authentication is not configured.')
        await runAuth(async () => {
          const result = await createUserWithEmailAndPassword(firebaseAuth, email, password)
          await updateProfile(result.user, { displayName: name })
          setUser(result.user)
        })
      },
      signInWithEmail: async (email, password) => {
        const firebaseAuth = auth
        if (!firebaseAuth) throw new Error('Firebase Authentication is not configured.')
        await runAuth(() => signInWithEmailAndPassword(firebaseAuth, email, password))
      },
      signInWithGoogle: async () => {
        const firebaseAuth = auth
        if (!firebaseAuth) throw new Error('Firebase Authentication is not configured.')
        await runAuth(() => signInWithPopup(firebaseAuth, googleProvider))
      },
      resetPassword: async (email) => {
        const firebaseAuth = auth
        if (!firebaseAuth) throw new Error('Firebase Authentication is not configured.')
        await runAuth(() => sendPasswordResetEmail(firebaseAuth, email))
      },
      enterGuestDemo: () => {
        localStorage.setItem('churnrescue_guest', 'true')
        setIsGuestDemo(true)
        setError('')
      },
      logout: async () => {
        if (auth && user) await signOut(auth)
        localStorage.removeItem('churnrescue_guest')
        setIsGuestDemo(false)
        setUser(null)
      },
      clearError: () => setError(''),
    }),
    [user, isGuestDemo, loading, error],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
