import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  MapPin,
  MoreHorizontal,
  Pencil,
} from 'lucide-react'

import {
  loadPlanningEvents,
  type EventResponse,
  type PlanningEvent,
  type PlanningEventColor,
  type PlanningGroup,
} from './groupApi'
import { queryKeys } from './queryClient'
import LoadingSkeleton from './components/LoadingSkeleton'
import PlanningEventDialog from './components/home/PlanningEventDialog'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const eventColorValues: Record<PlanningEventColor, string> = {
  yellow: 'var(--primary-yellow)',
  orange: 'var(--orange)',
  red: 'var(--red)',
  green: 'var(--green)',
  blue: 'var(--blue)',
  purple: 'var(--purple)',
}
const eventDarkColorValues: Record<PlanningEventColor, string> = {
  yellow: 'var(--dark-yellow-2)',
  orange: 'var(--dark-orange)',
  red: 'var(--dark-red)',
  green: 'var(--dark-green)',
  blue: 'var(--dark-blue)',
  purple: 'var(--dark-purple)',
}
const eventLightColorValues: Record<PlanningEventColor, string> = {
  yellow: 'var(--light-yellow)',
  orange: 'var(--light-orange)',
  red: 'var(--light-red)',
  green: 'var(--light-green)',
  blue: 'var(--light-blue)',
  purple: 'var(--light-purple)',
}

type CalendarProps = {
  group: PlanningGroup | undefined
  planningEventsEnabled: boolean
  userId: string
  onEventsChanged: () => Promise<void>
  onRespond: (eventId: string, response: EventResponse) => Promise<void>
}

type CalendarDialogState =
  | { mode: 'create'; date: string }
  | { mode: 'edit' | 'details'; eventId: string }
  | null

function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
}

function displayWeekday(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`)).toUpperCase()
}

function displayMonthDay(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
}

function displayTime(time: string | null) {
  if (!time) return ''
  const [hours, minutes] = time.slice(0, 5).split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

function EventResponseIcon({
  response,
  responseText,
}: {
  response: PlanningEvent['response_summary']
  responseText: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const Icon = response === 'all_accepted'
    ? Check
    : response === 'all_declined'
      ? Ban
      : MoreHorizontal

  return (
    <div className="calendar-event-response-container">
      <button
        type="button"
        className={`calendar-event-response calendar-event-response--${response}${isOpen ? ' calendar-event-response--expanded' : ''}`}
        aria-label={responseText}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="calendar-event-response__icon">
          <Icon aria-hidden="true" />
        </span>
        <ScrollingText
          text={responseText}
          viewportClassName={`calendar-event-response__text${isOpen ? ' calendar-event-response__text--expanded' : ''}`}
          trackClassName="calendar-event-response__text-track"
          textClassName="calendar-event-response__text-run"
          isActive={isOpen}
          maxTextWidthRem={18}
          viewportGutterRem={5}
        />
      </button>
    </div>
  )
}

function ScrollingText({
  text,
  viewportClassName,
  trackClassName,
  textClassName,
  isActive = true,
  maxTextWidthRem,
  viewportGutterRem = 0,
}: {
  text: string
  viewportClassName: string
  trackClassName: string
  textClassName: string
  isActive?: boolean
  maxTextWidthRem?: number
  viewportGutterRem?: number
}) {
  const viewportRef = useRef<HTMLSpanElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const [scrollDistance, setScrollDistance] = useState(0)

  useEffect(() => {
    const viewport = viewportRef.current
    const text = textRef.current
    if (!viewport || !text || !isActive) return

    const measure = () => {
      const textWidth = text.getBoundingClientRect().width
      const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const availableWidth = maxTextWidthRem === undefined
        ? viewport.clientWidth
        : Math.max(0, Math.min(
          maxTextWidthRem * rootFontSize,
          window.innerWidth - viewportGutterRem * rootFontSize,
        ))
      const nextScrollDistance = textWidth > availableWidth ? textWidth + 32 : 0
      setScrollDistance((current) => current === nextScrollDistance ? current : nextScrollDistance)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(text)
    return () => observer.disconnect()
  }, [text, isActive, maxTextWidthRem, viewportGutterRem])

  const isScrolling = isActive && scrollDistance > 0
  const scrollStyle: CSSProperties | undefined = isScrolling
    ? { '--calendar-title-scroll-distance': `-${scrollDistance}px` } as CSSProperties
    : undefined

  return (
    <span className={viewportClassName} ref={viewportRef}>
      <span
        className={`${trackClassName}${isScrolling ? ` ${trackClassName}--scrolling` : ''}`}
        style={scrollStyle}
      >
        <span className={textClassName} ref={textRef}>{text}</span>
        {isScrolling && (
          <span className={textClassName} aria-hidden="true">{text}</span>
        )}
      </span>
    </span>
  )
}

function ScrollingEventTitle({ title }: { title: string }) {
  return (
    <ScrollingText
      text={title}
      viewportClassName="calendar-week-expanded__title-viewport"
      trackClassName="calendar-week-expanded__title-track"
      textClassName="calendar-week-expanded__title-text"
    />
  )
}

function Calendar({
  group,
  planningEventsEnabled,
  userId,
  onEventsChanged,
  onRespond,
}: CalendarProps) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const today = new Date()
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })
  const touchStartX = useRef<number | null>(null)
  const [expandedWeekKey, setExpandedWeekKey] = useState('')
  const [expandedEventId, setExpandedEventId] = useState('')
  const [dialog, setDialog] = useState<CalendarDialogState>(null)
  const [eventDeleteWarning, setEventDeleteWarning] = useState('')

  const changeMonth = (amount: number) => {
    setExpandedWeekKey('')
    setExpandedEventId('')
    setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + amount, 1))
  }

  const toggleExpandedEvent = (weekKey: string, eventId: string) => {
    if (expandedWeekKey === weekKey && expandedEventId === eventId) {
      setExpandedWeekKey('')
      setExpandedEventId('')
      return
    }
    setExpandedWeekKey(weekKey)
    setExpandedEventId(eventId)
  }

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()
  const firstWeekday = new Date(year, month, 1).getDay()
  const dates = Array.from(
    { length: 42 },
    (_, index) => new Date(year, month, index - firstWeekday + 1),
  )
  const rangeStart = dates[0]
  const rangeEnd = dates[dates.length - 1]
  const rangeStartKey = rangeStart ? dateKey(rangeStart) : ''
  const rangeEndKey = rangeEnd ? dateKey(rangeEnd) : ''
  const [today] = useState(() => new Date())
  const groupId = group?.id
  const eventsQuery = useQuery({
    queryKey: queryKeys.planningEvents(
      userId,
      groupId ?? '',
      rangeStartKey,
      rangeEndKey,
    ),
    queryFn: () => {
      if (!groupId) throw new Error('Choose a group to load events.')
      return loadPlanningEvents(groupId, userId, rangeStartKey, rangeEndKey)
    },
    enabled: Boolean(groupId && planningEventsEnabled),
  })
  const events = eventsQuery.data ?? []
  const visibleEventError = eventsQuery.error instanceof Error
    ? eventsQuery.error.message
    : eventsQuery.isError
      ? "Unable to load this group's events."
      : ''
  const isLoadingEvents = Boolean(
    groupId
      && planningEventsEnabled
      && (eventsQuery.isPending || eventsQuery.isFetching),
  )
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(visibleMonth)

  const dialogEvent = dialog && dialog.mode !== 'create'
    ? events.find((event) => event.id === dialog.eventId)
    : undefined

  return (
    <section
      id="calendar-div"
      className={`calendar${group ? '' : ' calendar--disabled'}`}
      aria-label="Calendar"
      aria-disabled={!group}
      onTouchStart={(event) => {
        if (!group || !planningEventsEnabled) return
        touchStartX.current = event.touches[0]?.clientX ?? null
      }}
      onTouchEnd={(event) => {
        if (!group || !planningEventsEnabled) return
        const startX = touchStartX.current
        const endX = event.changedTouches[0]?.clientX
        touchStartX.current = null

        if (startX === null || endX === undefined) return

        const swipeDistance = endX - startX
        if (Math.abs(swipeDistance) >= 50) {
          changeMonth(swipeDistance < 0 ? 1 : -1)
        }
      }}
      onTouchCancel={() => {
        touchStartX.current = null
      }}
    >
      <div className="calendar-heading">
        <button
          type="button"
          className="calendar-nav"
          aria-label="Previous month"
          disabled={!group || !planningEventsEnabled}
          onClick={() => changeMonth(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <h2 className="calendar-month" aria-live="polite">{monthLabel}</h2>
        <button
          type="button"
          className="calendar-nav"
          aria-label="Next month"
          disabled={!group || !planningEventsEnabled}
          onClick={() => changeMonth(1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <div className="calendar-weekdays mb-3" aria-hidden="true" hidden={isLoadingEvents}>
        {WEEKDAYS.map((day) => (
          <div className="calendar-weekday" key={day}>{day}</div>
        ))}
      </div>
      {visibleEventError && (
        <div className="calendar-error flex items-center gap-2 font-momo text-sm" role="alert">
          <span>{visibleEventError}</span>
          <button type="button" onClick={() => void eventsQuery.refetch()} className="underline">
            Try again
          </button>
        </div>
      )}
      {eventDeleteWarning && <p className="calendar-error font-momo text-sm" role="alert">{eventDeleteWarning}</p>}
      {isLoadingEvents && (
        <LoadingSkeleton topic="events" className="my-2" />
      )}
      <div className="calendar-grid" hidden={isLoadingEvents}>
        {Array.from({ length: 6 }, (_, weekIndex) => {
          const week = dates.slice(weekIndex * 7, weekIndex * 7 + 7)
          const isThisWeek = week.some(
            (date) => date.toDateString() === today.toDateString(),
          )
          const weekStartKey = week[0] ? dateKey(week[0]) : ''
          const weekEvents = events.filter((event) => (
            week[0]
            && week[6]
            && event.event_date >= dateKey(week[0])
            && event.event_date <= dateKey(week[6])
          ))
          const shownEvent = expandedWeekKey === weekStartKey
            ? weekEvents.find((event) => event.id === expandedEventId)
            : undefined

          return (
            <div
              className={`calendar-week${isThisWeek ? ' calendar-week--this-week' : ''}${shownEvent ? ' calendar-week--expanded' : ''}`}
              key={week[0]?.getTime()}
            >
              {week.map((date) => {
                const isToday = date.toDateString() === today.toDateString()
                const isCurrentMonth = date.getMonth() === month
                const dayKey = dateKey(date)
                const dayEvents = events.filter((event) => event.event_date === dayKey)
                const firstDayEvent = dayEvents[0]

                return (
                  <div
                    className={`calendar-day${isCurrentMonth ? '' : ' calendar-day--outside'}${isToday ? ' calendar-day--today' : ''}`}
                    key={date.getTime()}
                    style={firstDayEvent
                      ? {
                        backgroundColor: isCurrentMonth
                          ? eventColorValues[firstDayEvent.color]
                          : eventLightColorValues[firstDayEvent.color],
                        color: eventDarkColorValues[firstDayEvent.color],
                      }
                      : undefined}
                  >
                    <button
                      type="button"
                      className="calendar-date"
                      aria-label={firstDayEvent
                        ? `Show ${firstDayEvent.title} on ${displayDate(dayKey)}`
                        : group && planningEventsEnabled
                          ? `Create an event on ${displayDate(dayKey)}`
                          : displayDate(dayKey)}
                      aria-current={isToday ? 'date' : undefined}
                      disabled={!group || !planningEventsEnabled}
                      onClick={() => {
                        if (!group || !planningEventsEnabled) return
                        if (firstDayEvent) {
                          toggleExpandedEvent(weekStartKey, firstDayEvent.id)
                        } else {
                          setDialog({ mode: 'create', date: dayKey })
                        }
                      }}
                    >
                      {date.getDate()}
                    </button>
                  </div>
                )
              })}
              {shownEvent && (
                <div
                  key={shownEvent.id}
                  className="calendar-week-expanded"
                  style={{ backgroundColor: eventColorValues[shownEvent.color] }}
                >
                  <span
                    className="calendar-week-expanded__weekday"
                    aria-hidden="true"
                    style={{ color: eventLightColorValues[shownEvent.color] }}
                  >
                    {displayWeekday(shownEvent.event_date)}
                  </span>
                  <div className="calendar-week-expanded__summary">
                    <span className="calendar-week-expanded__date">
                      <span className="calendar-week-expanded__date-number">
                        {Number(shownEvent.event_date.slice(8, 10))}
                      </span>
                      <span
                        className="calendar-week-expanded__date-badge"
                        aria-hidden="true"
                        style={{ backgroundColor: eventLightColorValues[shownEvent.color] }}
                      />
                    </span>
                    <div className="calendar-week-expanded__content min-w-0 flex-1">
                      <ScrollingEventTitle title={shownEvent.title} />
                      <p className="calendar-week-expanded__meta">
                        {displayMonthDay(shownEvent.event_date)} · {shownEvent.all_day
                          ? 'All day'
                          : `${displayTime(shownEvent.start_time)}–${displayTime(shownEvent.end_time)}`}
                      </p>
                      <p className="calendar-week-expanded__meta calendar-week-expanded__location">
                        <MapPin aria-hidden="true" />
                        <span>{shownEvent.location || 'Location not set'}</span>
                      </p>
                    </div>
                  </div>
                  <div className="calendar-week-expanded__actions">
                    <button
                      type="button"
                      aria-label={shownEvent.created_by === userId ? 'Edit event' : 'View event details'}
                      title={shownEvent.created_by === userId ? 'Edit event' : 'View event details'}
                      className="calendar-event-action"
                      onClick={() => setDialog({
                        mode: shownEvent.created_by === userId ? 'edit' : 'details',
                        eventId: shownEvent.id,
                      })}
                    >
                      {shownEvent.created_by === userId
                        ? <Pencil aria-hidden="true" />
                        : <Eye aria-hidden="true" />}
                    </button>
                  </div>
                  <EventResponseIcon
                    response={shownEvent.response_summary}
                    responseText={shownEvent.response_summary_text}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
      {planningEventsEnabled && dialog && group && (dialog.mode === 'create' || dialogEvent) && (
        <PlanningEventDialog
          key={dialog.mode === 'create' ? dialog.date : `${dialog.mode}-${dialog.eventId}`}
          mode={dialog.mode}
          group={group}
          userId={userId}
          selectedDate={dialog.mode === 'create' ? dialog.date : dialogEvent?.event_date ?? ''}
          event={dialogEvent}
          onClose={() => setDialog(null)}
          onSaved={onEventsChanged}
          onDeleteWarning={setEventDeleteWarning}
          onRespond={onRespond}
        />
      )}
    </section>
  )
}

export default Calendar
