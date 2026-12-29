import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function Calendar() {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const today = new Date()
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })
  const touchStartX = useRef<number | null>(null)

  const changeMonth = (amount: number) => {
    setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + amount, 1))
  }

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()
  const firstWeekday = new Date(year, month, 1).getDay()
  const dates = Array.from(
    { length: 42 },
    (_, index) => new Date(year, month, index - firstWeekday + 1),
  )
  const today = new Date()
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(visibleMonth)

  return (
    <section
      id="calendar-div"
      className="calendar"
      aria-label="Calendar"
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0]?.clientX ?? null
      }}
      onTouchEnd={(event) => {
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
          onClick={() => changeMonth(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <h2 className="calendar-month" aria-live="polite">{monthLabel}</h2>
        <button
          type="button"
          className="calendar-nav"
          aria-label="Next month"
          onClick={() => changeMonth(1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <div className="calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <div className="calendar-weekday" key={day}>{day}</div>
        ))}
      </div>
      <div className="calendar-grid">
        {Array.from({ length: 6 }, (_, weekIndex) => {
          const week = dates.slice(weekIndex * 7, weekIndex * 7 + 7)
          const isThisWeek = week.some(
            (date) => date.toDateString() === today.toDateString(),
          )

          return (
            <div
              className={`calendar-week${isThisWeek ? ' calendar-week--this-week' : ''}`}
              key={week[0].getTime()}
            >
              {week.map((date) => {
                const isToday = date.toDateString() === today.toDateString()
                const isCurrentMonth = date.getMonth() === month

                return (
                  <div
                    className={`calendar-day${isCurrentMonth ? '' : ' calendar-day--outside'}${isToday ? ' calendar-day--today' : ''}`}
                    key={date.getTime()}
                  >
                    <span>{date.getDate()}</span>
                    {isToday && (
                      <span
                        className="calendar-today-indicator"
                        data-today-indicator
                        aria-hidden="true"
                      />
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default Calendar
