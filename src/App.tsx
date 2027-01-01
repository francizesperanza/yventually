import { useCallback, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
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
  type PalType,
  type PlanningGroup,
} from './groupApi'
import { queryKeys } from './queryClient'
import './App.css'

type AppProps = {
  username: string
  userId: string
  onLogout: () => Promise<void>
}

const emptyHomeData: HomeData = {
  groups: [],
  notifications: [],
  pendingInvitations: [],
  unreadCount: 0,
  unreadMailCountByGroup: {},
  planningEventsEnabled: false,
}

function lastSelectedGroupKey(userId: string) {
  return `yventually:last-selected-group:${userId}`
}

function readLastSelectedGroup(userId: string) {
  try {
    return window.localStorage.getItem(lastSelectedGroupKey(userId)) ?? ''
  } catch (error) {
    console.error('Unable to restore the last selected recipient:', error)
    return ''
  }
}

function rememberSelectedGroup(userId: string, groupId: string) {
  try {
    window.localStorage.setItem(lastSelectedGroupKey(userId), groupId)
  } catch (error) {
    console.error('Unable to remember the selected recipient:', error)
  }
}

function App({ username, userId, onLogout }: AppProps) {
  const queryClient = useQueryClient()
  const homeDataQuery = useQuery({
    queryKey: queryKeys.home(userId),
    queryFn: () => loadHomeData(userId),
    refetchInterval: 30_000,
  })
  const homeData = homeDataQuery.data ?? emptyHomeData
  const isLoading = homeDataQuery.isPending
  const loadError = homeDataQuery.error instanceof Error
    ? homeDataQuery.error.message
    : homeDataQuery.isError
      ? 'Unable to load your pals and notifications.'
      : !homeDataQuery.isPending && !homeData.planningEventsEnabled
        ? 'Apply the planning-events Supabase migration to enable event planning. Your pals are still available.'
        : ''
  const [logoutError, setLogoutError] = useState('')
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState(() => ({
    userId,
    groupId: readLastSelectedGroup(userId),
  }))
  const selectedGroupId = selectedGroup.userId === userId
    ? selectedGroup.groupId
    : readLastSelectedGroup(userId)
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
  const [mailDraft, setMailDraft] = useState('')
  const [mailError, setMailError] = useState('')
  const [isSendingMail, setIsSendingMail] = useState(false)
  const [isNotificationDialogOpen, setIsNotificationDialogOpen] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [isDeletingNotifications, setIsDeletingNotifications] = useState(false)
  const [respondingInvitationId, setRespondingInvitationId] = useState('')
  const [respondingEventId, setRespondingEventId] = useState('')
  const navigate = useNavigate()

  const mailMessagesQuery = useQuery({
    queryKey: queryKeys.palMessages(userId, mailGroupId),
    queryFn: () => loadPalMessages(mailGroupId),
    enabled: isMailDialogOpen && Boolean(mailGroupId),
  })

  const refreshHomeData = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.home(userId) })
  }, [queryClient, userId])

  const handleCalendarEventsChanged = useCallback(async () => {
    await Promise.all([
      refreshHomeData(),
      queryClient.invalidateQueries({ queryKey: queryKeys.planningEventsForUser(userId) }),
    ])
  }, [queryClient, refreshHomeData, userId])

  const selectGroup = (groupId: string) => {
    setSelectedGroup({ userId, groupId })
    rememberSelectedGroup(userId, groupId)
  }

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
      selectGroup(newGroupId)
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

  const handleMarkInboxRead = async (pal: PlanningGroup) => {
    setMailError('')

    try {
      const messages = await queryClient.fetchQuery({
        queryKey: queryKeys.palMessages(userId, pal.id),
        queryFn: () => loadPalMessages(pal.id),
        staleTime: 0,
      })
      const receivedMessageIds = messages
        .filter((message) => message.sender_id !== userId)
        .map((message) => message.id)
      await markPalMessagesRead(userId, receivedMessageIds)
      await refreshHomeData()
    } catch (error) {
      setMailError(error instanceof Error ? error.message : 'Unable to load your mail.')
    }
  }

  const handleOpenMail = (pal: PlanningGroup) => {
    setMailGroupId(pal.id)
    setMailDialogView('inbox')
    setMailDraft('')
    setMailError('')
    setIsMailDialogOpen(true)
    void handleMarkInboxRead(pal)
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.palMessages(userId, pal.id) }),
        refreshHomeData(),
      ])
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
      await handleCalendarEventsChanged()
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
    ?? homeData.groups[0]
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
          selectedGroupId={activeGroup?.id ?? ''}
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
            selectGroup(groupId)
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
          messages={mailMessagesQuery.data ?? []}
          draft={mailDraft}
          error={mailError || (
            mailMessagesQuery.error instanceof Error
              ? mailMessagesQuery.error.message
              : mailMessagesQuery.isError
                ? 'Unable to load your mail.'
                : ''
          )}
          isLoading={mailMessagesQuery.isPending}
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
