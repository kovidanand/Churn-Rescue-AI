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
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { auth, googleProvider } from '../services/firebase'
import {
  AuthContext,
  authErrorMessage,
  type AuthContextValue,
} from './authUtils'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(() => Boolean(auth))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setLoading(false)
    })
  }, [])

  const runAuth = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
    } catch (reason) {
      setError(authErrorMessage(reason))
      throw reason
    }
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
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
      logout: async () => {
        if (auth && user) await signOut(auth)
        setUser(null)
      },
      clearError: () => setError(''),
    }),
    [user, loading, error],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
