import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { supabase } from './auth'
import LoginPage from './LoginPage'

vi.mock('./auth', () => ({
  supabase: {
    auth: {
      signInWithOAuth: vi.fn(),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
    },
  },
}))

function renderLoginPage(mode: 'login' | 'signup' = 'login') {
  return render(
    <MemoryRouter>
      <LoginPage mode={mode} onAuthenticated={vi.fn()} />
    </MemoryRouter>,
  )
}

describe('LoginPage legal consent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requires age and terms confirmation before email signup', async () => {
    const user = userEvent.setup()
    renderLoginPage('signup')

    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'Jamie')
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'jamie@example.com')
    await user.type(screen.getByLabelText(/Password/), 'StrongPass1!')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Confirm that you are at least 16 and agree to the Terms and Conditions.',
    )
    expect(supabase?.auth.signUp).not.toHaveBeenCalled()
  })

  it('requires age and terms confirmation before Google sign-in', async () => {
    const user = userEvent.setup()
    renderLoginPage('signup')

    await user.click(screen.getByRole('button', { name: 'Continue with Gmail' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Confirm that you are at least 16 and agree to the Terms and Conditions before continuing with Google.',
    )
    expect(supabase?.auth.signInWithOAuth).not.toHaveBeenCalled()
  })

  it('does not show signup consent on the login page', () => {
    renderLoginPage()

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Terms and Conditions' })).not.toBeInTheDocument()
  })
})
