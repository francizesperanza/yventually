import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'

import { supabase } from './auth'
import ErrorMarquee from './ErrorMarquee'
import './App.css'

type LoginPageProps = {
  mode?: 'login' | 'signup'
  initialError?: string
  onAuthenticated: (session: Session | null) => void
}

const passwordSymbols = "!@#$%^&*()_+-=[]{};':\"\\|<>?,./`~"

function meetsPasswordRequirements(password: string) {
  return password.length >= 8
    && /[A-Z]/.test(password)
    && /[a-z]/.test(password)
    && /\d/.test(password)
    && [...password].some((character) => passwordSymbols.includes(character))
}

function LoginPage({
  mode = 'login',
  initialError = '',
  onAuthenticated,
}: LoginPageProps) {
  const isSignup = mode === 'signup'
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [hasAcceptedLegalTerms, setHasAcceptedLegalTerms] = useState(false)
  const [error, setError] = useState(initialError)
  const [status, setStatus] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  const getReturnPath = () => {
    const from = location.state?.from
    if (from && typeof from === 'object' && 'pathname' in from && typeof from.pathname === 'string') {
      const pathname = from.pathname
      const search = 'search' in from && typeof from.search === 'string' ? from.search : ''
      const hash = 'hash' in from && typeof from.hash === 'string' ? from.hash : ''
      return `${pathname}${search}${hash}`
    }
    return '/'
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setStatus('')

    if (isSignup && !username.trim()) {
      setError('Please choose a username.')
      return
    }

    if (isSignup && !hasAcceptedLegalTerms) {
      setError('Confirm that you are at least 16 and agree to the Terms and Conditions.')
      return
    }

    if (isSignup && !meetsPasswordRequirements(password)) {
      setError('Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a symbol.')
      return
    }

    if (!supabase) {
      setError('Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment.')
      return
    }

    setIsSubmitting(true)
    try {
      if (isSignup) {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${getReturnPath()}`,
            data: { username: username.trim() },
          },
        })

        if (authError) {
          setError(authError.message)
        } else if (data.session) {
          onAuthenticated(data.session)
          navigate(getReturnPath(), { replace: true })
        } else {
          setStatus('Check your email to confirm your account.')
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })

        if (authError) {
          setError(authError.message)
        } else {
          onAuthenticated(data.session)
          navigate(getReturnPath(), { replace: true })
        }
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Authentication failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const continueWithGoogle = async () => {
    setError('')
    setStatus('')

    if (isSignup && !hasAcceptedLegalTerms) {
      setError('Confirm that you are at least 16 and agree to the Terms and Conditions before continuing with Google.')
      return
    }

    if (!supabase) {
      setError('Authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment.')
      return
    }

    setIsGoogleLoading(true)
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${getReturnPath()}` },
      })

      if (authError) setError(authError.message)
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Google sign-in failed. Please try again.')
    } finally {
      setIsGoogleLoading(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[28rem] flex-col justify-center px-6 py-12">
      <header className="mb-8 text-center">
        <div className="wordmark inline-block text-2xl italic leading-tight">yventually</div>
        <h1 className="mt-3 font-instrument italic mt-10 text-4xl">
          {isSignup ? 'Sign Up' : 'Login'}
        </h1>
      </header>

      <button
        type="button"
        onClick={continueWithGoogle}
        disabled={isGoogleLoading}
        className="flex min-h-14 w-full items-center justify-center gap-3 bg-[var(--light-gray)] px-4 font-momo text-lg text-[var(--primary-black)] transition-colors hover:bg-[var(--light-yellow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)]"
      >
        {isGoogleLoading ? 'Connecting…' : 'Continue with Gmail'}
        <img
          src="https://www.gstatic.com/images/branding/product/1x/gmail_48dp.png"
          alt=""
          aria-hidden="true"
          width="24"
          height="24"
        />
      </button>
      {isSignup && (
        <label className="mt-4 flex items-start gap-2 font-momo text-sm">
          <input
            type="checkbox"
            checked={hasAcceptedLegalTerms}
            onChange={(event) => setHasAcceptedLegalTerms(event.target.checked)}
            className="mt-1 size-4 flex-none accent-[var(--primary-black)]"
          />
          <span>
            I confirm that I am at least 16 years old, have read the{' '}
            <Link className="text-[var(--dark-blue)] underline" to="/terms">Terms and Conditions</Link>,
            {' '}and acknowledge the{' '}
            <Link className="text-[var(--dark-blue)] underline" to="/privacy">Privacy Policy</Link>.
          </span>
        </label>
      )}

      <div className="my-6 flex items-center gap-3 font-momo text-sm text-[var(--primary-gray)]">
        <span className="h-px flex-1 bg-[var(--primary-gray)] opacity-40" />
        or
        <span className="h-px flex-1 bg-[var(--primary-gray)] opacity-40" />
      </div>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        {isSignup && (
          <label className="flex -rotate-3 flex-col gap-1 text-xl font-instrument italic">
            Username
            <input
              type="text"
              name="username"
              autoComplete="username"
              placeholder="your-cute-name"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              className="min-h-12 border-4 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg not-italic outline-none focus:border-[var(--dark-yellow)]"
            />
          </label>
        )}

        <label className="flex -rotate-3 flex-col gap-1 text-xl font-instrument italic">
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="min-h-12 border-4 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg not-italic outline-none focus:border-[var(--dark-yellow)]"
          />
        </label>

        <label className="flex mb-10 rotate-3 flex-col text-xl gap-1 font-instrument italic text-right">
          Password
          <input
            type="password"
            name="password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={isSignup ? 8 : undefined}
            aria-describedby={isSignup ? 'password-requirements' : undefined}
            className="min-h-12 border-4 font-momo border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-instrument text-lg outline-none focus:border-[var(--dark-yellow)]"
          />
          {isSignup && (
            <span id="password-requirements" className="text-sm not-italic">
              At least 8 characters, with uppercase and lowercase letters, a number, and a symbol.
            </span>
          )}
        </label>

        {error && <ErrorMarquee message={error} />}
        {status && <p className="font-momo text-sm text-[var(--dark-green)]" role="status">{status}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-10 min-h-14 w-full border-[var(--primary-black)] bg-[var(--primary-yellow)] px-4 font-momo text-xl text-[var(--primary-black)] transition-colors hover:bg-[var(--orange-yellow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)] disabled:cursor-wait disabled:opacity-60"
        >
          {isSubmitting ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}
        </button>
      </form>

      <p className="mt-6 text-center text-xl font-instrument italic ">
        <br />
        <Link
          to={isSignup ? '/login' : '/signup'}
          state={location.state}
          className="text-[var(--dark-blue)] underline underline-offset-4 hover:text-[var(--primary-black)]"
        >
          {isSignup ? 'Log in instead' : 'Make an account instead'}
        </Link>
      </p>
    </main>
  )
}

export default LoginPage
