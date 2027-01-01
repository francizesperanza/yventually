import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import HomeDashboard from './components/home/HomeDashboard'
import InviteDialog from './components/home/InviteDialog'
import MailDialog, { type MailTab } from './components/home/MailDialog'
import NotificationsDialog from './components/home/NotificationsDialog'
import {
  createGroupInvites,
  deleteAllNotifications,
  getPalDisplayName,
  loadPalMessages,
  loadHomeData,
  markNotificationsRead,
  markPalMessagesRead,
  respondToPlanningEvent,
  respondToInvitation,
  saveCoupleNickname,
  sendPalMessage,
  type AppNotification,
  type EventResponse,
  type HomeData,
  type PalMessage,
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
    unreadMailCountByGroup: {},
    planningEventsEnabled: false,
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
  const [isMailDialogOpen, setIsMailDialogOpen] = useState(false)
  const [mailDialogView, setMailDialogView] = useState<MailTab>('inbox')
  const [mailGroupId, setMailGroupId] = useState('')
  const [mailMessages, setMailMessages] = useState<PalMessage[]>([])
  const [mailDraft, setMailDraft] = useState('')
  const [mailError, setMailError] = useState('')
  const [isLoadingMail, setIsLoadingMail] = useState(false)
  const [isSendingMail, setIsSendingMail] = useState(false)
  const [isNotificationDialogOpen, setIsNotificationDialogOpen] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [isDeletingNotifications, setIsDeletingNotifications] = useState(false)
  const [respondingInvitationId, setRespondingInvitationId] = useState('')
  const [respondingEventId, setRespondingEventId] = useState('')
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0)
  const navigate = useNavigate()

  const refreshHomeData = useCallback(async () => {
    try {
      const data = await loadHomeData(userId)
      setHomeData(data)
      setCalendarRefreshKey((key) => key + 1)
      setLoadError(data.planningEventsEnabled
        ? ''
        : 'Apply the planning-events Supabase migration to enable event planning. Your pals are still available.')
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

  const handleCalendarEventsChanged = useCallback(async () => {
    await refreshHomeData()
  }, [refreshHomeData])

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

  const handleLoadMail = async (pal: PlanningGroup, markInboxRead = false) => {
    setMailError('')
    setIsLoadingMail(true)

    try {
      const messages = await loadPalMessages(pal.id)
      setMailMessages(messages)
      if (markInboxRead) {
        const receivedMessageIds = messages
          .filter((message) => message.sender_id !== userId)
          .map((message) => message.id)
        await markPalMessagesRead(userId, receivedMessageIds)
        await refreshHomeData()
      }
    } catch (error) {
      setMailError(error instanceof Error ? error.message : 'Unable to load your mail.')
    } finally {
      setIsLoadingMail(false)
    }
  }

  const handleOpenMail = (pal: PlanningGroup) => {
    setMailGroupId(pal.id)
    setMailDialogView('inbox')
    setMailMessages([])
    setMailDraft('')
    setMailError('')
    setIsMailDialogOpen(true)
    void handleLoadMail(pal, true)
  }

  const handleSendMail = async (
    event: FormEvent<HTMLFormElement>,
    pal: PlanningGroup,
  ) => {
    event.preventDefault()
    setMailError('')
    const body = mailDraft.trim()

    if (!body) {
      setMailError('Write a message before sending.')
      return
    }
    if ([...body].length > 500) {
      setMailError('Messages can be up to 500 characters.')
      return
    }

    setIsSendingMail(true)
    try {
      await sendPalMessage(pal.id, body)
      setMailDraft('')
      setMailDialogView('sent')
      void handleLoadMail(pal)
    } catch (error) {
      setMailError(error instanceof Error ? error.message : 'Unable to send your mail.')
    } finally {
      setIsSendingMail(false)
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

  const handleDeleteAllNotifications = async () => {
    setNotificationError('')
    setIsDeletingNotifications(true)

    try {
      await deleteAllNotifications(userId)
      await refreshHomeData()
    } catch (error) {
      setNotificationError(error instanceof Error ? error.message : 'Unable to delete your notifications.')
    } finally {
      setIsDeletingNotifications(false)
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

  const handleRespondToEvent = async (eventId: string, response: EventResponse) => {
    setRespondingEventId(eventId)

    try {
      await respondToPlanningEvent(eventId, response)
      await refreshHomeData()
    } finally {
      setRespondingEventId('')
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

  const activeGroup = homeData.groups.find((group) => group.id === selectedGroupId)
  const activePalName = activeGroup ? getPalDisplayName(activeGroup) : ''
  const activeUnreadMailCount = activeGroup
    ? homeData.unreadMailCountByGroup[activeGroup.id] ?? 0
    : 0
  const mailGroup = homeData.groups.find((group) => group.id === mailGroupId)
  const pendingInvitationIds = new Set(
    homeData.pendingInvitations.map((invitation) => invitation.id),
  )

  return (
    <>
      <HomeDashboard
        username={username}
        isLoading={isLoading}
        homeData={homeData}
        planningEventsEnabled={homeData.planningEventsEnabled}
        userId={userId}
        activeGroup={activeGroup}
        calendarRefreshKey={calendarRefreshKey}
        activePalName={activePalName}
        unreadMailCount={activeUnreadMailCount}
        loadError={loadError}
        logoutError={logoutError}
        isLoggingOut={isLoggingOut}
        onOpenPals={handleOpenInviteDialog}
        onOpenMail={() => {
          if (activeGroup) handleOpenMail(activeGroup)
        }}
        onOpenNotifications={() => void handleOpenNotifications()}
        onCalendarEventsChanged={handleCalendarEventsChanged}
        onRespondToEvent={handleRespondToEvent}
        onLogout={() => void handleSayGoodbye()}
      />
      {isInviteDialogOpen && (
        <InviteDialog
          homeData={homeData}
          selectedGroupId={selectedGroupId}
          groupDialogView={groupDialogView}
          palType={palType}
          groupName={groupName}
          inviteEmails={inviteEmails}
          inviteError={inviteError}
          isSendingInvites={isSendingInvites}
          nicknameDrafts={nicknameDrafts}
          nicknameError={nicknameError}
          savingNicknameGroupId={savingNicknameGroupId}
          expandedNicknameGroupId={expandedNicknameGroupId}
          onClose={() => setIsInviteDialogOpen(false)}
          onToggleView={() => setGroupDialogView((view) => view === 'new' ? 'groups' : 'new')}
          onSubmitInvites={(event) => void handleSendInvites(event)}
          onSelectGroup={(groupId) => {
            setSelectedGroupId(groupId)
            setIsInviteDialogOpen(false)
          }}
          onToggleNickname={(groupId) => setExpandedNicknameGroupId((currentId) => (
            currentId === groupId ? '' : groupId
          ))}
          onChangeNickname={(groupId, value) => setNicknameDrafts((drafts) => ({
            ...drafts,
            [groupId]: value,
          }))}
          onSaveNickname={(event, group) => void handleSaveNickname(event, group)}
          onChangePalType={setPalType}
          onChangeGroupName={setGroupName}
          onChangeInviteEmails={setInviteEmails}
        />
      )}
      {isNotificationDialogOpen && (
        <NotificationsDialog
          notifications={homeData.notifications}
          pendingInvitationIds={pendingInvitationIds}
          notificationError={notificationError}
          respondingInvitationId={respondingInvitationId}
          respondingEventId={respondingEventId}
          isDeletingNotifications={isDeletingNotifications}
          onClose={() => setIsNotificationDialogOpen(false)}
          onDeleteAll={() => void handleDeleteAllNotifications()}
          onRespond={(notification, decision) => void handleInvitationResponse(notification, decision)}
          onRespondToEvent={handleRespondToEvent}
        />
      )}
      {isMailDialogOpen && mailGroup && (
        <MailDialog
          group={mailGroup}
          userId={userId}
          username={username}
          view={mailDialogView}
          messages={mailMessages}
          draft={mailDraft}
          error={mailError}
          isLoading={isLoadingMail}
          isSending={isSendingMail}
          onClose={() => setIsMailDialogOpen(false)}
          onChangeView={(view) => {
            setMailError('')
            setMailDialogView(view)
          }}
          onSendMail={(event) => void handleSendMail(event, mailGroup)}
          onDraftChange={setMailDraft}
        />
      )}
    </>
  )
}

export default App
