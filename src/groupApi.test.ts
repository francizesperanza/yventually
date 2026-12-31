import { describe, expect, it } from 'vitest'

import {
  describePlanningEventResponses,
  isPlanningEventComplete,
  summarizePlanningEventResponses,
} from './groupApi'

describe('describePlanningEventResponses', () => {
  it('uses each invitee name and response in the status description', () => {
    expect(describePlanningEventResponses([
      { user_id: 'creator', response: 'accepted' },
      { user_id: 'pal-1', response: 'thinking' },
      { user_id: 'pal-2', response: 'declined' },
    ], 'creator', new Map([
      ['pal-1', 'Alex'],
      ['pal-2', 'Sam'],
    ]))).toBe('Alex is still thinking, Sam declined')
  })

  it('shows everyone accepted when all invitees accept', () => {
    expect(describePlanningEventResponses([
      { user_id: 'creator', response: 'accepted' },
      { user_id: 'pal-1', response: 'accepted' },
    ], 'creator', new Map([['pal-1', 'Alex']]))).toBe('Everyone accepted')
  })
})

describe('summarizePlanningEventResponses', () => {
  it('reports accepted only after every invitee accepts', () => {
    expect(summarizePlanningEventResponses([
      { user_id: 'creator', response: 'accepted' },
      { user_id: 'pal-1', response: 'accepted' },
      { user_id: 'pal-2', response: 'accepted' },
    ], 'creator')).toBe('all_accepted')
  })

  it('reports declined only after every invitee declines', () => {
    expect(summarizePlanningEventResponses([
      { user_id: 'creator', response: 'accepted' },
      { user_id: 'pal-1', response: 'declined' },
      { user_id: 'pal-2', response: 'declined' },
    ], 'creator')).toBe('all_declined')
  })

  it('reports mixed while any invitee is thinking, pending, or responses differ', () => {
    expect(summarizePlanningEventResponses([
      { user_id: 'creator', response: 'accepted' },
      { user_id: 'pal-1', response: 'accepted' },
      { user_id: 'pal-2', response: 'thinking' },
    ], 'creator')).toBe('mixed')
  })
})

describe('isPlanningEventComplete', () => {
  it('keeps an all-day event active through its local calendar date', () => {
    const event = {
      event_date: '2026-01-10',
      all_day: true,
      end_time: null,
      time_zone: 'America/Los_Angeles',
    }

    expect(isPlanningEventComplete(event, new Date('2026-01-11T07:59:00Z'))).toBe(false)
    expect(isPlanningEventComplete(event, new Date('2026-01-11T08:00:00Z'))).toBe(true)
  })

  it('uses the event time zone when deciding whether a timed event has ended', () => {
    const event = {
      event_date: '2026-01-10',
      all_day: false,
      end_time: '18:00:00',
      time_zone: 'America/Los_Angeles',
    }

    expect(isPlanningEventComplete(event, new Date('2026-01-11T01:59:00Z'))).toBe(false)
    expect(isPlanningEventComplete(event, new Date('2026-01-11T02:00:00Z'))).toBe(true)
  })
})
