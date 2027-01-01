import { Inbox, PenLine, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import ErrorMarquee from '../../ErrorMarquee'
import LoadingSkeleton from '../LoadingSkeleton'
import PaginationControls, { ITEMS_PER_PAGE } from '../PaginationControls'
import { getPalDisplayName } from '../../groupApi'
import type { PalMessage, PlanningGroup } from '../../groupApi'

export type MailTab = 'inbox' | 'sent' | 'add'

const mailTabs = [
  { tab: 'inbox', label: 'Inbox', Icon: Inbox },
  { tab: 'sent', label: 'Sent mail', Icon: Send },
  { tab: 'add', label: 'Write mail', Icon: PenLine },
] as const

type MailDialogProps = {
  group: PlanningGroup
  userId: string
  username: string
  view: MailTab
  messages: PalMessage[]
  draft: string
  error: string
  isLoading: boolean
  isSending: boolean
  onClose: () => void
  onChangeView: (view: MailTab) => void
  onSendMail: (event: FormEvent<HTMLFormElement>) => void
  onDraftChange: (draft: string) => void
}

function MailDialog({
  group,
  userId,
  username,
  view,
  messages,
  draft,
  error,
  isLoading,
  isSending,
  onClose,
  onChangeView,
  onSendMail,
  onDraftChange,
}: MailDialogProps) {
  const [page, setPage] = useState(0)
  const visibleMessages = messages.filter((message) => (
    view === 'inbox'
      ? message.sender_id !== userId
      : message.sender_id === userId
  ))
  const totalPages = Math.ceil(visibleMessages.length / ITEMS_PER_PAGE)
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0))
  const pageMessages = visibleMessages.slice(
    currentPage * ITEMS_PER_PAGE,
    (currentPage + 1) * ITEMS_PER_PAGE,
  )

  const handleChangeView = (nextView: MailTab) => {
    setPage(0)
    onChangeView(nextView)
  }

  return (
    <div
      className="app-dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        aria-labelledby="mail-dialog-title"
        aria-modal="true"
        className="app-dialog-panel flex w-full max-w-md flex-col overflow-hidden border-4 border-[var(--primary-black)] bg-[var(--bg)] shadow-xl"
        role="dialog"
      >
        <div className="mb-4 flex flex-none items-start justify-between gap-4">
          <h2 id="mail-dialog-title" className="truncate font-instrument text-3xl italic">Mail</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mail"
            className="font-momo text-2xl"
          >
            ×
          </button>
        </div>
        {error && <ErrorMarquee message={error} />}
        <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto">
          {view === 'add' ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                setPage(0)
                onSendMail(event)
              }}
            >
              <p className="font-momo text-sm">
                To: {group.kind === 'couple' ? getPalDisplayName(group) : group.name ?? 'your pals'}
              </p>
              <label htmlFor="pal-mail-body" className="sr-only font-instrument text-xl">Message</label>
              <textarea
                id="pal-mail-body"
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                maxLength={500}
                rows={7}
                placeholder="Write a message…"
                aria-describedby="pal-mail-character-count"
                className="resize-y border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] p-3 font-momo"
              />
              <div className="flex items-center justify-between gap-3 font-momo text-sm">
                <p id="pal-mail-character-count">{[...draft.trim()].length}/500</p>
                <p className="truncate">From: {username}</p>
              </div>
              <button
                type="submit"
                disabled={isSending}
                className="flex min-h-12 items-center justify-center gap-2 border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-4 font-momo disabled:opacity-60"
              >
                <Send aria-hidden="true" className="size-4" />
                {isSending ? 'Sending…' : 'Send mail'}
              </button>
            </form>
          ) : isLoading ? (
            <LoadingSkeleton topic="mail" className="py-3" />
          ) : visibleMessages.length === 0 ? (
            <p className="font-momo">
              {view === 'inbox' ? 'No mail in your inbox yet.' : 'No sent mail yet.'}
            </p>
          ) : (
            <>
              <ul className="flex flex-col gap-4">
                {pageMessages.map((message) => (
                  <li
                    key={message.id}
                    className="border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] p-3"
                  >
                    <p className="whitespace-pre-wrap py-2 font-momo">{message.body}</p>
                    <div className="flex items-end justify-between gap-2">
                      <p className="font-momo text-sm">
                        {view === 'inbox'
                          ? `From: ${message.sender_name}`
                          : `To: ${message.recipient_label}`}
                      </p>
                      <time
                        className="text-right text-xs text-[var(--primary-gray)]"
                        dateTime={message.created_at}
                      >
                        {new Date(message.created_at).toLocaleString()}
                      </time>
                    </div>
                  </li>
                ))}
              </ul>
              <PaginationControls
                currentPage={currentPage}
                totalPages={totalPages}
                label={`${view === 'inbox' ? 'Inbox' : 'Sent mail'} list`}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
        <nav aria-label="Mail tabs" className="mt-4 grid flex-none grid-cols-3 gap-2 border-t-2 border-[var(--primary-black)] pt-3">
          {mailTabs.map(({ tab, label, Icon }) => (
            <button
              key={tab}
              type="button"
              aria-pressed={view === tab}
              onClick={() => handleChangeView(tab)}
              className={`flex min-h-11 leading-none items-center justify-center gap-1 border-2 border-[var(--primary-black)] px-2 font-momo text-sm ${view === tab ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}
            >
              <Icon aria-hidden="true" className="size-4 flex-none" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </section>
    </div>
  )
}

export default MailDialog
