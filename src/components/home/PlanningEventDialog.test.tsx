import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  deletePlanningEvent,
  loadPlanningEventDeletionPicturePaths,
  loadPlanningEventReviews,
  type PlanningEvent,
  type PlanningGroup,
} from '../../groupApi'
import PlanningEventDialog from './PlanningEventDialog'

vi.mock('../../groupApi', () => ({
  createPlanningEvent: vi.fn(),
  deletePlanningEvent: vi.fn(),
  getPalDisplayName: vi.fn(() => 'Friends'),
  isPlanningEventComplete: vi.fn(() => true),
  loadPlanningEventDeletionPicturePaths: vi.fn(),
  loadPlanningEventReviews: vi.fn(),
  savePlanningEventReview: vi.fn(),
  updatePlanningEvent: vi.fn(),
}))

const event: PlanningEvent = {
  id: 'event-1',
  group_id: 'group-1',
  created_by: 'user-1',
  title: 'Picnic',
  description: 'Bring a blanket and snacks.',
  event_date: '2026-01-01',
  all_day: true,
  start_time: null,
  end_time: null,
  time_zone: 'UTC',
  color: 'yellow',
  location: 'Park',
  picture_paths: [],
  picture_urls: [],
  response: 'accepted',
  response_summary: 'all_accepted',
  response_summary_text: 'Everyone accepted',
}

const group: PlanningGroup = {
  id: 'group-1',
  name: 'Friends',
  kind: 'group',
  created_at: '2027-01-01T00:00:00.000Z',
  partnerUsername: null,
  partnerNickname: null,
}

function renderEventDialog(mode: 'edit' | 'details', eventOverride: PlanningEvent = event) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  })
  const onClose = vi.fn()
  const onSaved = vi.fn().mockResolvedValue(undefined)
  const onDeleteWarning = vi.fn()

  const view = render(
    <QueryClientProvider client={queryClient}>
      <PlanningEventDialog
        mode={mode}
        group={group}
        userId="user-1"
        selectedDate={eventOverride.event_date}
        event={eventOverride}
        onClose={onClose}
        onSaved={onSaved}
        onDeleteWarning={onDeleteWarning}
        onRespond={vi.fn().mockResolvedValue(undefined)}
      />
    </QueryClientProvider>,
  )

  return { ...view, onClose, onSaved, onDeleteWarning, queryClient }
}

describe('PlanningEventDialog', () => {
  it('deletes an owned event from the dialog and refreshes its data', async () => {
    const user = userEvent.setup()
    vi.mocked(loadPlanningEventDeletionPicturePaths).mockResolvedValue([])
    vi.mocked(deletePlanningEvent).mockResolvedValue(null)
    const { onClose, onSaved } = renderEventDialog('edit')

    await user.click(screen.getByRole('button', { name: 'Delete event' }))

    await waitFor(() => {
      expect(deletePlanningEvent).toHaveBeenCalledWith(event.id, [])
      expect(onSaved).toHaveBeenCalledOnce()
      expect(onClose).toHaveBeenCalledOnce()
    })
  })

  it('does not offer deletion in the details view', () => {
    renderEventDialog('details', { ...event, created_by: 'pal-1' })

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete event' })).not.toBeInTheDocument()
  })

  it('shows the event description to invitees in the details view only', () => {
    const inviteeView = renderEventDialog('details', { ...event, created_by: 'pal-1' })

    expect(screen.getByText('Bring a blanket and snacks.')).toBeInTheDocument()
    inviteeView.unmount()

    renderEventDialog('details')
    expect(screen.queryByText('Bring a blanket and snacks.')).not.toBeInTheDocument()
  })

  it('lets the creator edit the event description', () => {
    renderEventDialog('edit')

    expect(screen.getByRole('textbox', { name: /Event description/ })).toHaveValue(
      'Bring a blanket and snacks.',
    )
  })

  it('keeps the review editor collapsed until requested', async () => {
    const user = userEvent.setup()
    vi.mocked(loadPlanningEventReviews).mockResolvedValue([])
    renderEventDialog('details')

    await user.click(screen.getByRole('button', { name: 'Reviews' }))
    expect(await screen.findByText('No reviews yet.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Comment' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Write a review' }))
    expect(screen.getByRole('textbox', { name: 'Comment' })).toBeInTheDocument()
  })
})
