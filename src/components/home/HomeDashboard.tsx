import { BellIcon, PenTool } from 'lucide-react'

import Calendar from '../../Calendar'
import ErrorMarquee from '../../ErrorMarquee'
import LoadingSkeleton from '../LoadingSkeleton'
import type { EventResponse, HomeData, PlanningGroup } from '../../groupApi'

type HomeDashboardProps = {
  username: string
  isLoading: boolean
  homeData: HomeData
  planningEventsEnabled: boolean
  userId: string
  activeGroup: PlanningGroup | undefined
  activePalName: string
  unreadMailCount: number
  loadError: string
  logoutError: string
  isLoggingOut: boolean
  onOpenPals: () => void
  onOpenMail: () => void
  onOpenNotifications: () => void
  onCalendarEventsChanged: () => Promise<void>
  onRespondToEvent: (eventId: string, response: EventResponse) => Promise<void>
  onLogout: () => void
}

function HomeDashboard({
  username,
  isLoading,
  homeData,
  planningEventsEnabled,
  userId,
  activeGroup,
  activePalName,
  unreadMailCount,
  loadError,
  logoutError,
  isLoggingOut,
  onOpenPals,
  onOpenMail,
  onOpenNotifications,
  onCalendarEventsChanged,
  onRespondToEvent,
  onLogout,
}: HomeDashboardProps) {
  const recentNotifications = homeData.notifications.slice(0, 5)
  const hasRecentNotifications = recentNotifications.length > 0
  const notificationMessages = hasRecentNotifications
    ? recentNotifications.map((notification) => notification.message)
    : ['No notifications yet.']

  return (
    <main className="home-dashboard mx-auto min-h-dvh w-full flex flex-col pt-10 items-center justify-start">
      <div id="home-logo" className="home-dashboard__logo wordmark italic w-full pr-6 text-right">yventually</div>
      <div id="home-upper-div" className="flex gap-3 mt-10 flex-col w-full items-center px-2">
        {isLoading ? (
          <LoadingSkeleton topic="pals" className="px-2" />
        ) : homeData.groups.length === 0 ? (
          <div className="flex w-full items-center px-2">
            <p className="font-instrument text-2xl italic">
              No plans yet. Write to someone?
            </p>
            <button
              type="button"
              onClick={onOpenPals}
              aria-label="Write to someone"
              className="grid size-12 flex-none place-items-center"
            >
              <PenTool aria-hidden="true" className="size-6 -rotate-90" />
            </button>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2 font-momo">
            <span>To:</span>
            <span className="min-w-0 truncate text-3xl italic font-instrument">{activePalName}</span>
            <button
              type="button"
              onClick={onOpenPals}
              aria-label="Open pals"
              title="Open pals"
              className="grid size-10 flex-none place-items-center"
            >
              <PenTool aria-hidden="true" className="size-5 -rotate-90" />
            </button>
          </div>
        )}
        {activeGroup && (
          <button
            id="messages"
            type="button"
            onClick={onOpenMail}
            aria-label={`Open mail with ${activePalName}, ${unreadMailCount} unread messages`}
            className="relative flex min-h-[10rem] w-full cursor-pointer items-end overflow-hidden border-0 bg-transparent text-left mail-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)]"
          >
            <div className="flex items-end pl-1 text-4xl leading-none">Mail</div>
            <div aria-hidden="true" className="pointer-events-none absolute -right-5 -bottom-10 h-full w-[30%] ws-stamp"></div>
            <span
              aria-hidden="true"
              className="absolute right-0 top-0 z-10 grid size-8 place-items-center rounded-full border-4 border-[var(--primary-black)] bg-[var(--primary-yellow)] font-momo text-sm"
            >
              {unreadMailCount > 99 ? '99+' : unreadMailCount}
            </span>
          </button>
        )}
      </div>
      <Calendar
        group={activeGroup}
        planningEventsEnabled={planningEventsEnabled}
        userId={userId}
        onEventsChanged={onCalendarEventsChanged}
        onRespond={onRespondToEvent}
      />
      {loadError && (
        <div className="home-dashboard__error">
          <ErrorMarquee message={loadError} />
        </div>
      )}
      <div id="notif-div" className="flex h-[3.5rem] w-full items-center bg-[var(--dark-yellow)]">
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={`Open notifications, ${homeData.unreadCount} unread`}
          className="notification-ticker-button flex h-full w-full items-center"
        >
          <span className="notification-ticker__badge">
            <BellIcon aria-hidden="true" className="size-7 rotate-25 fill-black text-black" />
            <span>{homeData.unreadCount > 99 ? '99+' : homeData.unreadCount}</span>
          </span>
          <span className="notification-ticker__viewport" aria-hidden="true">
            <span className={`notification-ticker__track${hasRecentNotifications ? '' : ' notification-ticker__track--static'}`}>
              {(hasRecentNotifications ? [0, 1] : [0]).map((copy) => (
                <span className="notification-ticker__group" key={copy}>
                  {notificationMessages.map((message, index) => (
                    <span className="notification-ticker__message ml-2" key={`${copy}-${index}`}>
                      {message}
                    </span>
                  ))}
                </span>
              ))}
            </span>
          </span>
        </button>
      </div>
      <footer id="home-lower-div" className="home-dashboard__footer pt-20 flex flex-col gap-3 w-full mt-30 h-[3rem] items-center justify-end">
        <div className="font-momo flex w-full items-center justify-end mr-4">
          From:
          <span className="pl-2 text-3xl italic font-instrument">{username}</span>
        </div>
        {logoutError && <ErrorMarquee message={logoutError} />}
        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          aria-label="Say Goodbye and log out"
          className="relative flex w-full cursor-pointer items-end justify-end overflow-hidden border-0 bg-[var(--primary-yellow)] px-3 py-2 pt-20 font-momo text-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)] disabled:cursor-wait disabled:opacity-70"
        >
          <span aria-hidden="true" className="door pointer-events-none absolute -bottom-0 left-0 z-1 h-[150%] w-[80%]" />
          <span className="y-outline relative z-3">
            {isLoggingOut ? 'Goodbye…' : 'Say Goodbye'}
          </span>
        </button>
      </footer>
    </main>
  )
}

export default HomeDashboard
