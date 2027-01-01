import { ArrowLeft, ArrowRight, Check, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import ErrorMarquee from '../../ErrorMarquee'
import PaginationControls, { ITEMS_PER_PAGE } from '../PaginationControls'
import { getPalDisplayName } from '../../groupApi'
import type { HomeData, PalType, PlanningGroup } from '../../groupApi'

type InviteDialogProps = {
  homeData: HomeData
  selectedGroupId: string
  groupDialogView: 'groups' | 'new'
  palType: PalType
  groupName: string
  inviteEmails: string
  inviteError: string
  isSendingInvites: boolean
  nicknameDrafts: Record<string, string>
  nicknameError: string
  savingNicknameGroupId: string
  expandedNicknameGroupId: string
  onClose: () => void
  onToggleView: () => void
  onSubmitInvites: (event: FormEvent<HTMLFormElement>) => void
  onSelectGroup: (groupId: string) => void
  onToggleNickname: (groupId: string) => void
  onChangeNickname: (groupId: string, value: string) => void
  onSaveNickname: (event: FormEvent<HTMLFormElement>, group: PlanningGroup) => void
  onChangePalType: (type: PalType) => void
  onChangeGroupName: (value: string) => void
  onChangeInviteEmails: (value: string) => void
}

function InviteDialog({
  homeData,
  selectedGroupId,
  groupDialogView,
  palType,
  groupName,
  inviteEmails,
  inviteError,
  isSendingInvites,
  nicknameDrafts,
  nicknameError,
  savingNicknameGroupId,
  expandedNicknameGroupId,
  onClose,
  onToggleView,
  onSubmitInvites,
  onSelectGroup,
  onToggleNickname,
  onChangeNickname,
  onSaveNickname,
  onChangePalType,
  onChangeGroupName,
  onChangeInviteEmails,
}: InviteDialogProps) {
  const [page, setPage] = useState(0)
  const totalPages = Math.ceil(homeData.groups.length / ITEMS_PER_PAGE)
  const currentPage = Math.min(page, Math.max(totalPages - 1, 0))
  const pageGroups = homeData.groups.slice(
    currentPage * ITEMS_PER_PAGE,
    (currentPage + 1) * ITEMS_PER_PAGE,
  )

  const handleToggleView = () => {
    setPage(0)
    onToggleView()
  }

  return (
    <div
      className="app-dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        aria-labelledby="invite-dialog-title"
        aria-modal="true"
        className="app-dialog-panel scrollbar-hidden w-full max-w-md overflow-y-auto border-4 border-[var(--primary-black)] bg-[var(--bg)] shadow-xl"
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="invite-dialog-title" className="font-instrument text-3xl italic">
            {homeData.groups.length === 0
              ? 'Write to your pals'
              : groupDialogView === 'new'
                ? 'New pals'
                : 'Manage pals'}
          </h2>
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invite dialog"
              className="font-momo text-2xl"
            >
              ×
            </button>
          </div>
        </div>
        {homeData.groups.length > 0 && (
          <button
            type="button"
            onClick={handleToggleView}
            aria-label={groupDialogView === 'new' ? 'Back to pals' : 'Create new pals'}
            title={groupDialogView === 'new' ? 'Back to pals' : 'Create new pals'}
            className="flex size-8 justify-center gap-1 w-full mb-5 place-items-center border-2 border-[var(--primary-black)] bg-[var(--light-yellow)]"
          >
            {groupDialogView === 'new' ? 'Manage pals' : 'Add new pals'}
            {groupDialogView === 'new'
              ? <ArrowLeft aria-hidden="true" className="size-4" />
              : <Plus aria-hidden="true" className="size-4" />}
          </button>
        )}
        {groupDialogView === 'groups' && homeData.groups.length > 0 ? (
          <div className="flex flex-col gap-3">
            {nicknameError && <ErrorMarquee message={nicknameError} />}
            {pageGroups.map((group) => (
              <div key={group.id} className="flex flex-col gap-2">
                <div className={`flex min-h-14 items-center gap-2 border-2 border-[var(--primary-black)] px-3 ${group.id === selectedGroupId ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}>
                  <button
                    type="button"
                    aria-current={group.id === selectedGroupId ? 'true' : undefined}
                    onClick={() => onSelectGroup(group.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left font-momo"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{getPalDisplayName(group)}</span>
                      <span className="text-xs uppercase">{group.kind === 'couple' ? 'Couple' : 'Group'}</span>
                    </span>
                  </button>
                  <span className="flex flex-none items-center gap-2">
                    {group.kind === 'couple' && group.partnerUsername && (
                      <button
                        type="button"
                        aria-label={`${expandedNicknameGroupId === group.id ? 'Close' : 'Edit'} nickname for ${group.partnerUsername}`}
                        aria-expanded={expandedNicknameGroupId === group.id}
                        title="Edit nickname"
                        onClick={() => onToggleNickname(group.id)}
                        className="grid size-8 place-items-center"
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                      </button>
                    )}
                    {group.id === selectedGroupId ? (
                      <>
                        <Check aria-hidden="true" className="size-5" />
                        <span className="sr-only">Current pals</span>
                      </>
                    ) : (
                      <>
                        <ArrowRight aria-hidden="true" className="size-5" />
                        <span className="sr-only">Switch pals</span>
                      </>
                    )}
                  </span>
                </div>
                {group.kind === 'couple'
                && group.partnerUsername
                && expandedNicknameGroupId === group.id ? (
                  <form
                    id={`nickname-panel-${group.id}`}
                    className="flex flex-col gap-2 border-2 border-[var(--primary-black)] p-3"
                    onSubmit={(event) => onSaveNickname(event, group)}
                  >
                    <label className="flex flex-col gap-1 font-instrument text-xl">
                      My nickname for {group.partnerUsername}
                      <input
                        value={nicknameDrafts[group.id] ?? group.partnerNickname ?? ''}
                        onChange={(event) => onChangeNickname(group.id, event.target.value)}
                        maxLength={40}
                        placeholder={group.partnerUsername}
                        className="min-h-10 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-2 font-momo text-lg"
                      />
                      <span>Leave blank to show their username.</span>
                    </label>
                    <button
                      type="submit"
                      disabled={savingNicknameGroupId === group.id}
                      className="min-h-10 self-end border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-3 font-momo disabled:opacity-60"
                    >
                      {savingNicknameGroupId === group.id ? 'Saving…' : 'Save nickname'}
                    </button>
                  </form>
                ) : group.kind === 'couple' && !group.partnerUsername ? (
                  <p className="px-2 font-momo text-sm">Nicknames are available after your pal accepts.</p>
                ) : null}
              </div>
            ))}
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              label="Pal list"
              onPageChange={setPage}
            />
          </div>
        ) : (
          <form
            id="new-group-panel"
            className="flex flex-col gap-4"
            onSubmit={onSubmitInvites}
          >
            <fieldset className="flex flex-col gap-2 font-momo">
              <legend className="font-instrument text-xl">What kind of pals are you making?</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['couple', 'group'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={palType === type}
                    onClick={() => onChangePalType(type)}
                    className={`min-h-11 border-2 border-[var(--primary-black)] px-2 ${palType === type ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}
                  >
                    {type === 'couple' ? 'Couple' : 'Group'}
                  </button>
                ))}
              </div>
            </fieldset>
            {palType === 'group' ? (
              <label className="flex flex-col gap-1 font-instrument text-xl">
                Group name
                <input
                  value={groupName}
                  onChange={(event) => onChangeGroupName(event.target.value)}
                  maxLength={60}
                  required
                  className="min-h-12 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg"
                />
              </label>
            ) : (
              <p className="font-momo text-xs">
                A couple has two people. Each of you can optionally set a nickname for the other after they accept;
                usernames are shown by default.
              </p>
            )}
            <label className="flex flex-col gap-1 font-instrument text-xl">
              {palType === 'couple' ? 'Their Yventually account email' : 'Yventually account email(s)'}
              <textarea
                value={inviteEmails}
                onChange={(event) => onChangeInviteEmails(event.target.value)}
                placeholder={palType === 'couple'
                  ? 'yourpal@example.com'
                  : 'friend@example.com, another@example.com'}
                rows={palType === 'couple' ? 1 : 3}
                required
                className="resize-y border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] p-3 font-momo text-lg"
              />
              <span className="text-xs">
                {palType === 'couple'
                  ? 'Invite one person who already has an account. They will see the invitation in their notifications.'
                  : 'Invite people who already have an account. They will see the invitation in their notifications. Separate addresses with commas or new lines; invite up to 10 pals.'}
              </span>
            </label>
            {inviteError && <ErrorMarquee message={inviteError} />}
            <button
              type="submit"
              disabled={isSendingInvites}
              className="min-h-12 border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-4 font-momo disabled:opacity-60"
            >
              {isSendingInvites
                ? 'Creating invitations…'
                : palType === 'couple'
                  ? 'Invite as a couple'
                  : 'Create group and invite pals'}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}

export default InviteDialog
