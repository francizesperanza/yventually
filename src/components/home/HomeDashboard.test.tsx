import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { AppNotification, HomeData } from '../../groupApi'
import HomeDashboard from './HomeDashboard'

function createNotification(index: number): AppNotification {
  return {
    id: `notification-${index}`,
    kind: 'event_deleted',
    message: `Notice ${index}`,
    created_at: `2027-01-01T00:0${index}:00.000Z`,
    read_at: null,
    invitation_id: null,
    message_id: null,
    event_id: null,
    event_response: null,
  }
}

function renderDashboard(notifications: AppNotification[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const homeData: HomeData = {
    groups: [],
    notifications,
    pendingInvitations: [],
    unreadCount: 0,
    unreadMailCountByGroup: {},
    planningEventsEnabled: false,
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <HomeDashboard
        username="Jamie"
        isLoading={false}
        homeData={homeData}
        planningEventsEnabled={false}
        userId="user-1"
        activeGroup={undefined}
        activePalName=""
        unreadMailCount={0}
        loadError=""
        logoutError=""
        isLoggingOut={false}
        onOpenPals={() => {}}
        onOpenMail={() => {}}
        onOpenNotifications={() => {}}
        onCalendarEventsChanged={async () => {}}
        onRespondToEvent={async () => {}}
        onLogout={() => {}}
      />
    </QueryClientProvider>,
  )
}

describe('HomeDashboard notification marquee', () => {
  it('displays no more than the five newest notifications', () => {
    const { container } = renderDashboard(
      Array.from({ length: 6 }, (_, index) => createNotification(index + 1)),
    )
    const firstMarqueeCopy = container.querySelector('.notification-ticker__group')

    expect(firstMarqueeCopy).toHaveTextContent('Notice 1')
    expect(firstMarqueeCopy).toHaveTextContent('Notice 5')
    expect(firstMarqueeCopy).not.toHaveTextContent('Notice 6')
  })

  it('shows all notifications when fewer than five are available', () => {
    const { container } = renderDashboard(
      [createNotification(1), createNotification(2)],
    )
    const firstMarqueeCopy = container.querySelector('.notification-ticker__group')

    expect(firstMarqueeCopy).toHaveTextContent('Notice 1')
    expect(firstMarqueeCopy).toHaveTextContent('Notice 2')
  })
})
