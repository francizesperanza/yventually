import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import ErrorMarquee from './ErrorMarquee'
import { respondToInvitation } from './groupApi'
import './App.css'

type InvitePageProps = {
  token: string
}

function InvitePage({ token }: InvitePageProps) {
  const [error, setError] = useState('')
  const [isResponding, setIsResponding] = useState(false)
  const navigate = useNavigate()

  const handleResponse = async (decision: 'accepted' | 'declined') => {
    setError('')
    if (!token) {
      setError('This invitation link is missing its token.')
      return
    }

    setIsResponding(true)
    try {
      await respondToInvitation({ token }, decision)
      navigate('/', { replace: true })
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : 'Unable to respond to this invitation.')
    } finally {
      setIsResponding(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[28rem] flex-col justify-center px-6 py-12">
      <header className="mb-8 text-center">
        <div className="wordmark inline-block text-2xl italic leading-tight">yventually</div>
        <h1 className="mt-10 font-instrument text-4xl italic">You got a letter!</h1>
        <p className="mt-3 font-momo">Someone invited you to plan together. Accept to join their group.</p>
      </header>

      {error && <ErrorMarquee message={error} />}

      <div className="mt-6 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => void handleResponse('accepted')}
          disabled={isResponding}
          className="min-h-14 border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-4 font-momo text-xl disabled:opacity-60"
        >
          {isResponding ? 'Saving…' : 'Accept invitation'}
        </button>
        <button
          type="button"
          onClick={() => void handleResponse('declined')}
          disabled={isResponding}
          className="min-h-12 border-2 border-[var(--primary-black)] px-4 font-momo disabled:opacity-60"
        >
          Decline
        </button>
      </div>
    </main>
  )
}

export default InvitePage
