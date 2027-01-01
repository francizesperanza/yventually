import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { AppNotification } from '../../groupApi'
import NotificationsDialog from './NotificationsDialog'

function createNotification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'notification-1',
    kind: 'event_deleted',
    message: 'Alex cancelled the event "Dinner".',
    created_at: '2027-01-01T00:00:00.000Z',
    read_at: null,
    invitation_id: null,
    message_id: null,
    event_id: null,
    event_response: null,
    ...overrides,
  }
}

function renderDialog({
  notifications = [createNotification()],
  isDeletingNotifications = false,
  onDeleteAll = vi.fn(),
  onRespond = vi.fn(),
  onRespondToEvent = vi.fn().mockResolvedValue(undefined),
}: {
  notifications?: AppNotification[]
  isDeletingNotifications?: boolean
  onDeleteAll?: () => void
  onRespond?: (notification: AppNotification, decision: 'accepted' | 'declined') => void
  onRespondToEvent?: (eventId: string, response: 'accepted' | 'thinking' | 'declined') => Promise<void>
} = {}) {
  return render(
    <NotificationsDialog
      notifications={notifications}
      pendingInvitationIds={new Set()}
      notificationError=""
      respondingInvitationId=""
      respondingEventId=""
      isDeletingNotifications={isDeletingNotifications}
      onClose={vi.fn()}
      onDeleteAll={onDeleteAll}
      onRespond={onRespond}
      onRespondToEvent={onRespondToEvent}
    />,
  )
}

describe('NotificationsDialog', () => {
  it('offers delete-all with a trash button and disables it while deleting', async () => {
    const user = userEvent.setup()
    const onDeleteAll = vi.fn()
    const { rerender } = renderDialog({ onDeleteAll })

    await user.click(screen.getByRole('button', { name: 'Delete all notifications' }))
    expect(onDeleteAll).toHaveBeenCalledOnce()

    rerender(
      <NotificationsDialog
        notifications={[createNotification()]}
        pendingInvitationIds={new Set()}
        notificationError=""
        respondingInvitationId=""
        respondingEventId=""
        isDeletingNotifications
        onClose={vi.fn()}
        onDeleteAll={onDeleteAll}
        onRespond={vi.fn()}
        onRespondToEvent={vi.fn().mockResolvedValue(undefined)}
      />,
    )
    expect(screen.getByRole('button', { name: 'Delete all notifications' })).toBeDisabled()
  })

  it('hides the delete-all action when there are no notifications', () => {
    renderDialog({ notifications: [] })

    expect(screen.getByText('No notifications yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete all notifications' })).not.toBeInTheDocument()
  })

  it('submits an event response and displays a failure', async () => {
    const user = userEvent.setup()
    const onRespondToEvent = vi.fn().mockRejectedValue(new Error('Response failed.'))
    renderDialog({
      notifications: [createNotification({
        kind: 'event_invite',
        event_id: 'event-1',
      })],
      onRespondToEvent,
    })

    await user.click(screen.getByRole('button', { name: 'Accept' }))

    expect(onRespondToEvent).toHaveBeenCalledWith('event-1', 'accepted')
    expect(await screen.findByRole('alert')).toHaveTextContent('Response failed.')
  })
})
