import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  loadPlanningEvents,
  type PlanningEvent,
  type PlanningEventColor,
  type PlanningGroup,
} from './groupApi'
import Calendar from './Calendar'

vi.mock('./groupApi', () => ({
  loadPlanningEvents: vi.fn(),
}))

vi.mock('./components/home/PlanningEventDialog', () => ({
  default: () => null,
}))

const firstGroup: PlanningGroup = {
  id: 'group-1',
  name: 'First group',
  kind: 'group',
  created_at: '2027-01-01T00:00:00.000Z',
  partnerUsername: null,
  partnerNickname: null,
}

const secondGroup: PlanningGroup = {
  ...firstGroup,
  id: 'group-2',
  name: 'Second group',
}

function createEvent(date: string, color: PlanningEventColor = 'purple'): PlanningEvent {
  return {
    id: 'event-1',
    group_id: firstGroup.id,
    created_by: 'user-1',
    title: 'Color event',
    description: 'Invitees only details',
    event_date: date,
    all_day: true,
    start_time: null,
    end_time: null,
    time_zone: 'UTC',
    color,
    location: '',
    picture_paths: [],
    picture_urls: [],
    response: 'pending',
    response_summary: 'mixed',
    response_summary_text: 'Waiting for a response',
  }
}

function renderCalendar(group: PlanningGroup) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  })
  const props = {
    group,
    planningEventsEnabled: true,
    userId: 'user-1',
    onEventsChanged: vi.fn().mockResolvedValue(undefined),
    onRespond: vi.fn().mockResolvedValue(undefined),
  }
  const view = render(
    <QueryClientProvider client={queryClient}>
      <Calendar {...props} />
    </QueryClientProvider>,
  )

  return { ...view, queryClient, props }
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function todayKey() {
  return dateKey(new Date())
}

describe('Calendar', () => {
  it('shows the loading screen instead of dates while switching recipients', async () => {
    vi.mocked(loadPlanningEvents).mockResolvedValueOnce([])
    const { rerender, queryClient, props } = renderCalendar(firstGroup)
    await screen.findAllByRole('button', { name: /Create an event on/ })

    let finishLoading: ((events: PlanningEvent[]) => void) | undefined
    vi.mocked(loadPlanningEvents).mockImplementationOnce(() => new Promise((resolve) => {
      finishLoading = resolve
    }))
    rerender(
      <QueryClientProvider client={queryClient}>
        <Calendar {...props} group={secondGroup} />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Gathering your plans…')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Create an event on/ })).not.toBeInTheDocument()

    finishLoading?.([])
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Create an event on/ }).length).toBeGreaterThan(0)
    })
  })

  it.each([
    ['yellow', 'var(--dark-yellow-2)'],
    ['orange', 'var(--dark-orange)'],
    ['red', 'var(--dark-red)'],
    ['green', 'var(--dark-green)'],
    ['blue', 'var(--dark-blue)'],
    ['purple', 'var(--dark-purple)'],
  ] as const)('uses the dark %s shade for event date text', async (color, darkColor) => {
    vi.mocked(loadPlanningEvents).mockResolvedValueOnce([createEvent(todayKey(), color)])
    renderCalendar(firstGroup)

    const eventDateButton = await screen.findByRole('button', { name: /Show Color event on/ })
    const eventDay = eventDateButton.closest('.calendar-day')

    expect(eventDay).toHaveStyle({ color: darkColor })
  })

  it('uses the light event shade when its date is outside the current month', async () => {
    const today = new Date()
    const firstNextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1)
    vi.mocked(loadPlanningEvents).mockResolvedValueOnce([
      createEvent(dateKey(firstNextMonth)),
    ])
    renderCalendar(firstGroup)

    const eventDateButton = await screen.findByRole('button', { name: /Show Color event on/ })
    const eventDay = eventDateButton.closest('.calendar-day')

    expect(eventDay).toHaveClass('calendar-day--outside')
    expect(eventDay).toHaveStyle({
      backgroundColor: 'var(--light-purple)',
      color: 'var(--dark-purple)',
    })
  })
})
