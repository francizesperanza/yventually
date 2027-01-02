import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Session, User } from '@supabase/supabase-js'

import App from './App'
import InvitePage from './InvitePage'
import LegalPage from './LegalPage'
import LoginPage from './LoginPage'
import UsernameSetupPage from './UsernameSetupPage'
import LoadingSkeleton from './components/LoadingSkeleton'
import { supabase } from './auth'

function hasUsername(session: Session) {
  const username = session.user.user_metadata.username
  return typeof username === 'string' && username.trim().length > 0
}

function ProtectedHome({
  session,
  loading,
  onLogout,
}: {
  session: Session | null
  loading: boolean
  onLogout: () => Promise<void>
}) {
  const location = useLocation()

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[28rem] items-center px-4">
        <LoadingSkeleton topic="app" />
      </main>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (!hasUsername(session)) {
    return <Navigate to="/choose-username" replace />
  }

  return <App username={session.user.user_metadata.username} userId={session.user.id} onLogout={onLogout} />
}

function ProtectedInvite({ session, loading }: { session: Session | null; loading: boolean }) {
  const location = useLocation()

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[28rem] items-center px-4">
        <LoadingSkeleton topic="app" />
      </main>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (!hasUsername(session)) {
    return <Navigate to="/choose-username" replace state={{ from: location }} />
  }

  const token = new URLSearchParams(location.search).get('token') ?? ''
  return <InvitePage token={token} />
}

function AuthenticatedRedirect({
  session,
  sessionError,
  onAuthenticated,
}: {
  session: Session | null
  sessionError: string
  onAuthenticated: (session: Session | null) => void
}) {
  return session
    ? <Navigate to="/" replace />
    : <LoginPage initialError={sessionError} onAuthenticated={onAuthenticated} />
}

function AuthAppRoutes() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionError, setSessionError] = useState('')

  const handleLogout = async () => {
    if (!supabase) {
      throw new Error('Authentication is not configured.')
    }

    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) throw error
    setSession(null)
  }

  const handleUsernameSaved = (user: User) => {
    setSession((currentSession) => (
      currentSession ? { ...currentSession, user } : currentSession
    ))
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let isActive = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!isActive) return

      if (error) {
        console.error('Unable to restore the Supabase session:', error.message)
        setSessionError('Unable to restore your session. Please try logging in again.')
      }

      setSession(data.session)
      setLoading(false)
    }).catch((error: unknown) => {
      if (!isActive) return

      console.error('Unable to restore the Supabase session:', error)
      setSessionError('Unable to restore your session. Please try logging in again.')
      setLoading(false)
    })

    return () => {
      isActive = false
      subscription.unsubscribe()
    }
  }, [])

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <AuthenticatedRedirect
            session={session}
            sessionError={sessionError}
            onAuthenticated={setSession}
          />
        }
      />
      <Route
        path="/signup"
        element={
          session
            ? <Navigate to="/" replace />
            : <LoginPage mode="signup" initialError={sessionError} onAuthenticated={setSession} />
        }
      />
      <Route path="/privacy" element={<LegalPage document="privacy" />} />
      <Route path="/terms" element={<LegalPage document="terms" />} />
      <Route
        path="/choose-username"
        element={
          loading
            ? (
              <main className="mx-auto flex min-h-dvh w-full max-w-[28rem] items-center px-4">
                <LoadingSkeleton topic="app" />
              </main>
            )
            : !session
              ? <Navigate to="/login" replace />
              : hasUsername(session)
                ? <Navigate to="/" replace />
                : (
                  <UsernameSetupPage
                    email={session.user.email ?? ''}
                    onUsernameSaved={handleUsernameSaved}
                  />
                )
        }
      />
      <Route
        path="/invite"
        element={<ProtectedInvite session={session} loading={loading} />}
      />
      <Route
        path="/"
        element={<ProtectedHome session={session} loading={loading} onLogout={handleLogout} />}
      />
      <Route path="*" element={<Navigate to={session ? '/' : '/login'} replace />} />
    </Routes>
  )
}

function AuthApp() {
  return (
    <BrowserRouter>
      <AuthAppRoutes />
    </BrowserRouter>
  )
}

export default AuthApp
