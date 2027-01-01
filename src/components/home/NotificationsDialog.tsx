import { useState } from 'react'
import { Trash2 } from 'lucide-react'

import type { AppNotification, EventResponse, HomeData } from '../../groupApi'

import ErrorMarquee from '../../ErrorMarquee'
import PaginationControls, { ITEMS_PER_PAGE } from '../PaginationControls'

const eventResponseLabels: Record<EventResponse, string> = {
  accepted: 'Accepted',
  thinking: 'Thinking',
  declined: 'Declined',
}

type NotificationsDialogProps = {
  notifications: HomeData['notifications']
  pendingInvitationIds: ReadonlySet<string>
  notificationError: string
  respondingInvitationId: string
  respondingEventId: string
  isDeletingNotifications: boolean
  onClose: () => void
  onDeleteAll: () => void
  onRespond: (notification: AppNotification, decision: 'accepted' | 'declined') => void
  onRespondToEvent: (eventId: string, response: EventResponse) => Promise<void>
}

function NotificationsDialog({
  notifications,
  pendingInvitationIds,
  notificationError,
  respondingInvitationId,
  respondingEventId,
  isDeletingNotifications,
  onClose,
  onDeleteAll,
  onRespond,
  onRespondToEvent,
}: NotificationsDialogProps) {
  const [page, setPage] = useState(0)
  const [eventResponseError, setEventResponseError] = useState('')
  const totalPages = Math.ceil(notifications.length / ITEMS_PER_PAGE)
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0))
  const pageNotifications = notifications.slice(
    currentPage * ITEMS_PER_PAGE,
    (currentPage + 1) * ITEMS_PER_PAGE,
  )

  const handleEventResponse = (eventId: string, response: EventResponse) => {
    setEventResponseError('')
    void onRespondToEvent(eventId, response).catch((error: unknown) => {
      setEventResponseError(
        error instanceof Error ? error.message : 'Unable to respond to this event.',
      )
    })
  }

  return (
    <div
      className="app-dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        aria-labelledby="notification-dialog-title"
        aria-modal="true"
        className="app-dialog-panel w-full max-w-md overflow-y-auto border-4 border-[var(--primary-black)] bg-[var(--bg)] shadow-xl"
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="notification-dialog-title" className="font-instrument text-3xl italic">Notifications</h2>
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onDeleteAll}
                aria-label="Delete all notifications"
                title="Delete all notifications"
                disabled={isDeletingNotifications}
                className="grid size-10 place-items-center disabled:opacity-60"
              >
                <Trash2 aria-hidden="true" className="size-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="font-momo text-2xl"
            >
              ×
            </button>
          </div>
        </div>
        {notificationError && <ErrorMarquee message={notificationError} />}
        {notifications.length === 0 ? (
          <p className="font-momo">No notifications yet.</p>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {pageNotifications.map((notification) => {
                const eventId = notification.event_id

                return (
                  <li className="border-b border-[var(--primary-gray)] pb-3" key={notification.id}>
                    <p className="font-momo">{notification.message}</p>
                    <time className="text-sm text-[var(--primary-gray)]" dateTime={notification.created_at}>
                      {new Date(notification.created_at).toLocaleString()}
                    </time>
                    {notification.invitation_id && pendingInvitationIds.has(notification.invitation_id) && (
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={respondingInvitationId === notification.invitation_id}
                          onClick={() => onRespond(notification, 'accepted')}
                          className="border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-3 py-1 font-momo disabled:opacity-60"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={respondingInvitationId === notification.invitation_id}
                          onClick={() => onRespond(notification, 'declined')}
                          className="border-2 border-[var(--primary-black)] px-3 py-1 font-momo disabled:opacity-60"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                    {notification.kind === 'event_invite' && eventId && (
                      <div className="mt-2">
                        <p className="font-momo text-sm">
                          Your response: {notification.event_response === 'pending' || !notification.event_response
                            ? 'Not decided'
                            : eventResponseLabels[notification.event_response]}
                        </p>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          {([
                            ['accepted', 'Accept'],
                            ['thinking', 'Thinking'],
                            ['declined', 'Decline'],
                          ] as const).map(([response, label]) => (
                            <button
                              key={response}
                              type="button"
                              aria-pressed={notification.event_response === response}
                              disabled={respondingEventId === eventId || notification.event_response === response}
                              onClick={() => handleEventResponse(eventId, response)}
                              className={`min-h-10 border-2 border-[var(--primary-black)] px-2 font-momo text-sm disabled:opacity-60 ${notification.event_response === response ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {eventResponseError && (
                          <p className="mt-2 font-momo text-sm text-[var(--dark-red)]" role="alert">
                            {eventResponseError}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              label="Notification list"
              onPageChange={setPage}
            />
          </>
        )}
      </section>
    </div>
  )
}

export default NotificationsDialog
