import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'

import { supabase } from './auth'
import ErrorMarquee from './ErrorMarquee'
import './App.css'

type UsernameSetupPageProps = {
  email: string
  onUsernameSaved: (user: User) => void
}

function getEmailFirstName(email: string) {
  const localPart = email.split('@')[0] ?? ''
  return localPart.split(/[._+-]/)[0] ?? ''
}

function UsernameSetupPage({ email, onUsernameSaved }: UsernameSetupPageProps) {
  const [username, setUsername] = useState(() => getEmailFirstName(email))
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const getReturnPath = () => {
    const from = location.state?.from
    if (from && typeof from === 'object' && 'pathname' in from && typeof from.pathname === 'string') {
      const search = 'search' in from && typeof from.search === 'string' ? from.search : ''
      const hash = 'hash' in from && typeof from.hash === 'string' ? from.hash : ''
      return `${from.pathname}${search}${hash}`
    }
    return '/'
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    const chosenUsername = username.trim()
    if (!chosenUsername) {
      setError('Please choose a username.')
      return
    }

    if (!supabase) {
      setError('Authentication is not configured.')
      return
    }

    setIsSaving(true)
    try {
      const { data, error: updateError } = await supabase.auth.updateUser({
        data: { username: chosenUsername },
      })

      if (updateError) {
        setError(updateError.message)
      } else {
        onUsernameSaved(data.user)
        navigate(getReturnPath(), { replace: true })
      }
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to save your username. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[28rem] flex-col justify-center px-6 py-12">
      <header className="mb-8 text-center">
        <div className="wordmark inline-block text-2xl italic leading-tight">yventually</div>
        <h1 className="mt-10 font-instrument text-4xl italic">Choose your username</h1>
        <p className="mt-3 font-momo text-sm">
          We suggested one from your email. You can change it to anything you like.
        </p>
      </header>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <label className="flex -rotate-3 flex-col gap-1 font-instrument text-xl italic">
          Username
          <input
            type="text"
            name="username"
            autoComplete="username"
            placeholder={getEmailFirstName(email) || 'Choose a username'}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            className="min-h-12 border-4 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg not-italic outline-none focus:border-[var(--dark-yellow)]"
          />
        </label>

        {error && <ErrorMarquee message={error} />}

        <button
          type="submit"
          disabled={isSaving}
          className="mt-6 min-h-14 w-full border-0 bg-[var(--primary-yellow)] px-4 font-momo text-xl text-[var(--primary-black)] transition-colors hover:bg-[var(--orange-yellow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)] disabled:cursor-wait disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Continue'}
        </button>
      </form>
    </main>
  )
}

export default UsernameSetupPage
