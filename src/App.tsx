import { ArrowLeft, ArrowRight, BellIcon, Check, PenTool, Pencil, Plus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import Calendar from './Calendar'
import ErrorMarquee from './ErrorMarquee'
import NotificationMarquee from './NotificationMarquee'
import {
  createGroupInvites,
  getPalDisplayName,
  loadHomeData,
  markNotificationsRead,
  respondToInvitation,
  saveCoupleNickname,
  type AppNotification,
  type HomeData,
  type PalType,
  type PlanningGroup,
} from './groupApi'
import './App.css'

type AppProps = {
  username: string
  userId: string
  onLogout: () => Promise<void>
}

function App({ username, userId, onLogout }: AppProps) {
  const [logoutError, setLogoutError] = useState('')
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [homeData, setHomeData] = useState<HomeData>({
    groups: [],
    notifications: [],
    pendingInvitations: [],
    unreadCount: 0,
  })
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedGroupId, setSelectedGroupId] = useState('')
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false)
  const [groupDialogView, setGroupDialogView] = useState<'groups' | 'new'>('new')
  const [palType, setPalType] = useState<PalType>('group')
  const [groupName, setGroupName] = useState('')
  const [inviteEmails, setInviteEmails] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [isSendingInvites, setIsSendingInvites] = useState(false)
  const [nicknameDrafts, setNicknameDrafts] = useState<Record<string, string>>({})
  const [nicknameError, setNicknameError] = useState('')
  const [savingNicknameGroupId, setSavingNicknameGroupId] = useState('')
  const [expandedNicknameGroupId, setExpandedNicknameGroupId] = useState('')
  const [isNotificationDialogOpen, setIsNotificationDialogOpen] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [respondingInvitationId, setRespondingInvitationId] = useState('')
  const navigate = useNavigate()

  const refreshHomeData = useCallback(async () => {
    try {
      const data = await loadHomeData(userId)
      setHomeData(data)
      setLoadError('')
      setSelectedGroupId((currentId) => (
        data.groups.some((group) => group.id === currentId)
          ? currentId
          : data.groups[0]?.id ?? ''
      ))
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load your pals and notifications.')
    } finally {
      setIsLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void refreshHomeData()
    const interval = window.setInterval(() => {
      void refreshHomeData()
    }, 15000)

    return () => window.clearInterval(interval)
  }, [refreshHomeData])

  const handleOpenInviteDialog = () => {
    setPalType('group')
    setGroupName(`${username}'s pals`)
    setInviteEmails('')
    setInviteError('')
    setNicknameError('')
    setExpandedNicknameGroupId('')
    setNicknameDrafts(homeData.groups.reduce<Record<string, string>>((drafts, pal) => {
      if (pal.kind === 'couple') drafts[pal.id] = pal.partnerNickname ?? ''
      return drafts
    }, {}))
    setGroupDialogView(homeData.groups.length > 0 ? 'groups' : 'new')
    setIsInviteDialogOpen(true)
  }

  const handleSendInvites = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setInviteError('')
    const emails = [...new Set(
      inviteEmails.split(/[\s,;]+/).map((email) => email.trim().toLowerCase()).filter(Boolean),
    )]

    if (palType === 'group' && !groupName.trim()) {
      setInviteError('Please give your group a name.')
      return
    }
    if (emails.length === 0) {
      setInviteError('Enter at least one email address.')
      return
    }
    if (emails.length > 10) {
      setInviteError('You can invite up to 10 pals at a time.')
      return
    }
    if (palType === 'couple' && emails.length !== 1) {
      setInviteError('A couple needs exactly one other person.')
      return
    }
    if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      setInviteError('Check the email addresses and try again.')
      return
    }

    setIsSendingInvites(true)
    try {
      const newGroupId = await createGroupInvites(
        palType,
        palType === 'group' ? groupName.trim() : '',
        emails,
      )
      setSelectedGroupId(newGroupId)
      setIsInviteDialogOpen(false)
      await refreshHomeData()
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : 'Unable to create in-app invitations.')
      await refreshHomeData()
    } finally {
      setIsSendingInvites(false)
    }
  }

  const handleSaveNickname = async (
    event: FormEvent<HTMLFormElement>,
    pal: PlanningGroup,
  ) => {
    event.preventDefault()
    setNicknameError('')
    setSavingNicknameGroupId(pal.id)

    try {
      await saveCoupleNickname(pal.id, userId, nicknameDrafts[pal.id] ?? '')
      setExpandedNicknameGroupId('')
      await refreshHomeData()
    } catch (error) {
      setNicknameError(error instanceof Error ? error.message : 'Unable to save this nickname.')
    } finally {
      setSavingNicknameGroupId('')
    }
  }

  const handleOpenNotifications = async () => {
    setNotificationError('')
    setIsNotificationDialogOpen(true)

    try {
      const unreadIds = homeData.notifications
        .filter((notification) => notification.read_at === null)
        .map((notification) => notification.id)
      await markNotificationsRead(userId, unreadIds)
      await refreshHomeData()
    } catch (error) {
      setNotificationError(error instanceof Error ? error.message : 'Unable to load notifications.')
    }
  }

  const handleInvitationResponse = async (
    invitation: AppNotification,
    decision: 'accepted' | 'declined',
  ) => {
    if (!invitation.invitation_id) return
    setNotificationError('')
    setRespondingInvitationId(invitation.invitation_id)

    try {
      await respondToInvitation({ invitationId: invitation.invitation_id }, decision)
      await refreshHomeData()
    } catch (error) {
      setNotificationError(error instanceof Error ? error.message : 'Unable to respond to the invitation.')
    } finally {
      setRespondingInvitationId('')
    }
  }

  const handleSayGoodbye = async () => {
    setLogoutError('')
    setIsLoggingOut(true)

    try {
      await onLogout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Unable to log out. Please try again.')
    } finally {
      setIsLoggingOut(false)
    }
  }

  const activeGroup: PlanningGroup | undefined = homeData.groups.find(
    (group) => group.id === selectedGroupId,
  )
  const activePalName = activeGroup ? getPalDisplayName(activeGroup) : ''
  const pendingInvitationIds = new Set(
    homeData.pendingInvitations.map((invitation) => invitation.id),
  )

  return (
    <>
      <div className="mx-auto min-h-dvh w-full max-w-[28rem] flex flex-col pt-10 items-center justify-start">
        <div id="home-logo" className="wordmark italic w-full pr-6 text-right">yventually</div>
        <div id="home-upper-div" className="flex gap-3 mt-10 flex-col w-full items-center px-2">
          {isLoading ? (
            <p className="w-full px-2 font-momo text-sm" aria-live="polite">Loading your pals…</p>
          ) : homeData.groups.length === 0 ? (
            <div className="flex w-full items-center px-2">
              <p className="font-instrument text-2xl italic">
                No plans yet. Write to someone?
              </p>
              <button
                type="button"
                onClick={handleOpenInviteDialog}
                aria-label="Write to someone"
                className="grid size-12 flex-none place-items-center"
              >
                <PenTool aria-hidden="true" className="size-6 -rotate-90" />
              </button>
            </div>
          ) : (
            <div className="flex w-full items-center gap-2 font-momo">
              <span>From:</span>
              <span className="min-w-0 flex-1 truncate text-3xl italic font-instrument">{activePalName}</span>
              <span className="flex-none text-xs uppercase">
                {activeGroup?.kind === 'couple' ? 'Couple' : 'Group'}
              </span>
              <button
                type="button"
                onClick={handleOpenInviteDialog}
                aria-label="Open pals"
                title="Open pals"
                className="grid size-10 flex-none place-items-center"
              >
                <PenTool aria-hidden="true" className="size-5 -rotate-90" />
              </button>
            </div>
          )}
          {activeGroup && (
            <div id="messages" className="relative flex min-h-[18vh] w-full items-end overflow-hidden mail-background">
              <div className="flex items-end pl-1 text-4xl leading-none">Mail</div>
              <div className="absolute -right-5 -bottom-10 h-full w-[30%] ws-stamp"></div>
            </div>
          )}
        </div>
        <Calendar />
        {loadError && <ErrorMarquee message={loadError} />}
        <div id="notif-div" className="flex h-[3rem] w-full items-center justify-between bg-[var(--dark-yellow)]">
          <button
            type="button"
            onClick={handleOpenNotifications}
            aria-label={`Open notifications, ${homeData.unreadCount} unread`}
            className="flex h-full items-center bg-[var(--primary-yellow)] px-2 font-momo text-3xl"
          >
            {homeData.unreadCount}
            <BellIcon aria-hidden="true" className="ml-2 size-8 rotate-25 fill-black text-black" />
          </button>
          <NotificationMarquee messages={homeData.notifications.slice(0, 5).map(({ message }) => message)} />
        </div>
        <div id="home-lower-div" className="pt-20 flex flex-col gap-3 w-full mt-30 h-[3rem] items-center justify-end">
          <div className="font-momo flex w-full items-center justify-end mr-4">
            To:
            <span className="pl-2 text-3xl italic font-instrument">{username}</span>
          </div>
          {logoutError && <ErrorMarquee message={logoutError} />}
          <button
            type="button"
            onClick={handleSayGoodbye}
            disabled={isLoggingOut}
            aria-label="Say Goodbye and log out"
            className="relative flex w-full cursor-pointer items-end justify-end overflow-hidden border-0 bg-[var(--primary-yellow)] px-3 py-2 pt-20 font-momo text-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)] disabled:cursor-wait disabled:opacity-70"
          >
            <span aria-hidden="true" className="door pointer-events-none absolute -bottom-0 left-0 z-1 h-[150%] w-[80%]" />
            <span className="y-outline relative z-3">
              {isLoggingOut ? 'Goodbye…' : 'Say Goodbye'}
            </span>
          </button>
        </div>
      </div> 
      {isInviteDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsInviteDialogOpen(false)
          }}
        >
          <section
            aria-labelledby="invite-dialog-title"
            aria-modal="true"
            className="max-h-[80dvh] w-full max-w-md overflow-y-auto border-4 border-[var(--primary-black)] bg-[var(--bg)] p-5 shadow-xl"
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
                  onClick={() => setIsInviteDialogOpen(false)}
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
                onClick={() => setGroupDialogView((view) => view === 'new' ? 'groups' : 'new')}
                aria-label={groupDialogView === 'new' ? 'Back to pals' : 'Create new pals'}
                title={groupDialogView === 'new' ? 'Back to pals' : 'Create new pals'}
                className="flex size-8 justify-center gap-1 w-full mb-5 place-items-center border-2 border-[var(--primary-black)] bg-[var(--light-yellow)]"
              >
                {groupDialogView === 'new'
                  ? 'Manage pals'
                  : 'Add new pals'}
                {groupDialogView === 'new'
                  ? <ArrowLeft aria-hidden="true" className="size-4" />
                  : <Plus aria-hidden="true" className="size-4" />}
              </button>
            )}
            {groupDialogView === 'groups' && homeData.groups.length > 0 ? (
              <div className="flex flex-col gap-3">
                {nicknameError && <ErrorMarquee message={nicknameError} />}
                {homeData.groups.map((group) => (
                  <div key={group.id} className="flex flex-col gap-2">
                    <div className={`flex min-h-14 items-center gap-2 border-2 border-[var(--primary-black)] px-3 ${group.id === selectedGroupId ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}>
                      <button
                        type="button"
                        aria-current={group.id === selectedGroupId ? 'true' : undefined}
                        onClick={() => {
                          setSelectedGroupId(group.id)
                          setIsInviteDialogOpen(false)
                        }}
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
                            onClick={() => setExpandedNicknameGroupId((currentId) => (
                              currentId === group.id ? '' : group.id
                            ))}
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
                        onSubmit={(event) => void handleSaveNickname(event, group)}
                      >
                        <label className="flex flex-col gap-1 font-momo text-sm">
                          My nickname for {group.partnerUsername}
                          <input
                            value={nicknameDrafts[group.id] ?? group.partnerNickname ?? ''}
                            onChange={(event) => setNicknameDrafts((drafts) => ({
                              ...drafts,
                              [group.id]: event.target.value,
                            }))}
                            maxLength={40}
                            placeholder={group.partnerUsername}
                            className="min-h-10 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-2"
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
              </div>
            ) : (
              <form
                id="new-group-panel"
                className="flex flex-col gap-4"
                onSubmit={handleSendInvites}
              >
                <fieldset className="flex flex-col gap-2 font-momo">
                  <legend>What kind of pals are you making?</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(['couple', 'group'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={palType === type}
                        onClick={() => setPalType(type)}
                        className={`min-h-11 border-2 border-[var(--primary-black)] px-2 ${palType === type ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}
                      >
                        {type === 'couple' ? 'Couple' : 'Group'}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {palType === 'group' ? (
                  <label className="flex flex-col gap-1 font-momo">
                    Group name
                    <input
                      value={groupName}
                      onChange={(event) => setGroupName(event.target.value)}
                      maxLength={60}
                      required
                      className="min-h-12 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3"
                    />
                  </label>
                ) : (
                  <p className="font-momo text-xs">
                    A couple has two people. Each of you can optionally set a nickname for the other after they accept;
                    usernames are shown by default.
                  </p>
                )}
                <label className="flex flex-col gap-1 font-momo">
                  {palType === 'couple' ? 'Their Yventually account email' : 'Yventually account email(s)'}
                  <textarea
                    value={inviteEmails}
                    onChange={(event) => setInviteEmails(event.target.value)}
                    placeholder={palType === 'couple'
                      ? 'yourpal@example.com'
                      : 'friend@example.com, another@example.com'}
                    rows={palType === 'couple' ? 1 : 3}
                    required
                    className="resize-y border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] p-3"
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
      )}
      {isNotificationDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsNotificationDialogOpen(false)
          }}
        >
          <section
            aria-labelledby="notification-dialog-title"
            aria-modal="true"
            className="max-h-[80dvh] w-full max-w-md overflow-y-auto border-4 border-[var(--primary-black)] bg-[var(--bg)] p-5 shadow-xl"
            role="dialog"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 id="notification-dialog-title" className="font-instrument text-3xl italic">Notifications</h2>
              <button
                type="button"
                onClick={() => setIsNotificationDialogOpen(false)}
                aria-label="Close notifications"
                className="font-momo text-2xl"
              >
                ×
              </button>
            </div>
            {notificationError && <ErrorMarquee message={notificationError} />}
            {homeData.notifications.length === 0 ? (
              <p className="font-momo">No notifications yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {homeData.notifications.map((notification) => (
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
                          onClick={() => void handleInvitationResponse(notification, 'accepted')}
                          className="border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-3 py-1 font-momo disabled:opacity-60"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={respondingInvitationId === notification.invitation_id}
                          onClick={() => void handleInvitationResponse(notification, 'declined')}
                          className="border-2 border-[var(--primary-black)] px-3 py-1 font-momo disabled:opacity-60"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  )
}

export default App
