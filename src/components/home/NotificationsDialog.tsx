import { useState } from 'react'

import type { AppNotification, HomeData } from '../../groupApi'

import ErrorMarquee from '../../ErrorMarquee'
import PaginationControls, { ITEMS_PER_PAGE } from '../PaginationControls'

type NotificationsDialogProps = {
  notifications: HomeData['notifications']
  pendingInvitationIds: ReadonlySet<string>
  notificationError: string
  respondingInvitationId: string
  onClose: () => void
  onRespond: (notification: AppNotification, decision: 'accepted' | 'declined') => void
}

function NotificationsDialog({
  notifications,
  pendingInvitationIds,
  notificationError,
  respondingInvitationId,
  onClose,
  onRespond,
}: NotificationsDialogProps) {
  const [page, setPage] = useState(0)
  const totalPages = Math.ceil(notifications.length / ITEMS_PER_PAGE)
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0))
  const pageNotifications = notifications.slice(
    currentPage * ITEMS_PER_PAGE,
    (currentPage + 1) * ITEMS_PER_PAGE,
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        aria-labelledby="notification-dialog-title"
        aria-modal="true"
        className="scrollbar-hidden max-h-[80dvh] w-full max-w-md overflow-y-auto border-4 border-[var(--primary-black)] bg-[var(--bg)] p-5 shadow-xl"
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="notification-dialog-title" className="font-instrument text-3xl italic">Notifications</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="font-momo text-2xl"
          >
            ×
          </button>
        </div>
        {notificationError && <ErrorMarquee message={notificationError} />}
        {notifications.length === 0 ? (
          <p className="font-momo">No notifications yet.</p>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {pageNotifications.map((notification) => (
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
                </li>
              ))}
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
