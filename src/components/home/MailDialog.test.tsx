import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useState } from 'react'

import type { PalMessage, PlanningGroup } from '../../groupApi'
import MailDialog from './MailDialog'

const group: PlanningGroup = {
  id: 'group-1',
  name: 'Friends',
  kind: 'group',
  created_at: '2027-01-01T00:00:00.000Z',
  partnerUsername: null,
  partnerNickname: null,
}

const messages: PalMessage[] = [
  {
    id: 'message-in',
    group_id: group.id,
    sender_id: 'pal-1',
    sender_name: 'Alex',
    recipient_label: 'Friends',
    body: 'See you soon.',
    created_at: '2027-01-01T00:00:00.000Z',
  },
  {
    id: 'message-out',
    group_id: group.id,
    sender_id: 'user-1',
    sender_name: 'Jamie',
    recipient_label: 'Friends',
    body: 'I will be there.',
    created_at: '2027-01-01T00:01:00.000Z',
  },
]

function renderMail(view: 'inbox' | 'sent' | 'add', onSendMail = vi.fn()) {
  return render(
    <MailDialog
      group={group}
      userId="user-1"
      username="Jamie"
      view={view}
      messages={messages}
      draft=""
      error=""
      isLoading={false}
      isSending={false}
      onClose={vi.fn()}
      onChangeView={vi.fn()}
      onSendMail={onSendMail}
      onDraftChange={vi.fn()}
    />,
  )
}

describe('MailDialog', () => {
  it('shows received messages in the inbox and sent messages in the sent view', () => {
    const { rerender } = renderMail('inbox')

    expect(screen.getByText('See you soon.')).toBeInTheDocument()
    expect(screen.queryByText('I will be there.')).not.toBeInTheDocument()

    rerender(
      <MailDialog
        group={group}
        userId="user-1"
        username="Jamie"
        view="sent"
        messages={messages}
        draft=""
        error=""
        isLoading={false}
        isSending={false}
        onClose={vi.fn()}
        onChangeView={vi.fn()}
        onSendMail={vi.fn()}
        onDraftChange={vi.fn()}
      />,
    )

    expect(screen.getByText('I will be there.')).toBeInTheDocument()
    expect(screen.queryByText('See you soon.')).not.toBeInTheDocument()
  })

  it('passes the composed message to the send action', async () => {
    const user = userEvent.setup()
    const onSendMail = vi.fn()

    function MailComposerHarness() {
      const [draft, setDraft] = useState('')
      return (
        <MailDialog
          group={group}
          userId="user-1"
          username="Jamie"
          view="add"
          messages={messages}
          draft={draft}
          error=""
          isLoading={false}
          isSending={false}
          onClose={vi.fn()}
          onChangeView={vi.fn()}
          onSendMail={(event) => {
            event.preventDefault()
            onSendMail(draft)
          }}
          onDraftChange={setDraft}
        />
      )
    }

    render(
      <MailComposerHarness />,
    )

    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Hello pals')
    expect(screen.getByText('10/500')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send mail' }))

    expect(onSendMail).toHaveBeenCalledWith('Hello pals')
  })
})
