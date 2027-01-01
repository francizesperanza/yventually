import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { loadHomeData, type HomeData, type PlanningGroup } from './groupApi'
import App from './App'

vi.mock('./groupApi', () => ({
  createGroupInvites: vi.fn(),
  deleteAllNotifications: vi.fn(),
  getPalDisplayName: vi.fn((group: PlanningGroup) => group.name ?? 'Unnamed pals'),
  loadHomeData: vi.fn(),
  loadPalMessages: vi.fn(),
  markNotificationsRead: vi.fn(),
  markPalMessagesRead: vi.fn(),
  respondToPlanningEvent: vi.fn(),
  respondToInvitation: vi.fn(),
  saveCoupleNickname: vi.fn(),
  sendPalMessage: vi.fn(),
}))

vi.mock('./components/home/HomeDashboard', () => ({
  default: ({
    activePalName,
    onOpenPals,
  }: {
    activePalName: string
    onOpenPals: () => void
  }) => (
    <main>
      <output data-testid="active-recipient">{activePalName}</output>
      <button type="button" onClick={onOpenPals}>Open recipients</button>
    </main>
  ),
}))

vi.mock('./components/home/InviteDialog', () => ({
  default: ({
    homeData,
    onSelectGroup,
  }: {
    homeData: HomeData
    onSelectGroup: (groupId: string) => void
  }) => (
    <div role="dialog" aria-label="Recipients">
      {homeData.groups.map((group) => (
        <button
          key={group.id}
          type="button"
          onClick={() => onSelectGroup(group.id)}
        >
          Select {group.name}
        </button>
      ))}
    </div>
  ),
}))

const groups: PlanningGroup[] = [
  {
    id: 'group-1',
    name: 'Newest group',
    kind: 'group',
    created_at: '2027-01-02T00:00:00.000Z',
    partnerUsername: null,
    partnerNickname: null,
  },
  {
    id: 'group-2',
    name: 'Last planned with',
    kind: 'group',
    created_at: '2027-01-01T00:00:00.000Z',
    partnerUsername: null,
    partnerNickname: null,
  },
]

const homeData: HomeData = {
  groups,
  notifications: [],
  pendingInvitations: [],
  unreadCount: 0,
  unreadMailCountByGroup: {},
  planningEventsEnabled: true,
}

function renderApp(userId = 'user-1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })

  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <App username="Jamie" userId={userId} onLogout={vi.fn().mockResolvedValue(undefined)} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  return { ...view, queryClient }
}

describe('App recipient selection', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.mocked(loadHomeData).mockResolvedValue(homeData)
  })

  it('restores the last selected recipient after the app is reopened', async () => {
    const user = userEvent.setup()
    const firstSession = renderApp()

    await waitFor(() => {
      expect(screen.getByTestId('active-recipient')).toHaveTextContent('Newest group')
    })
    await user.click(screen.getByRole('button', { name: 'Open recipients' }))
    await user.click(screen.getByRole('button', { name: 'Select Last planned with' }))

    expect(screen.getByTestId('active-recipient')).toHaveTextContent('Last planned with')
    expect(window.localStorage.getItem('yventually:last-selected-group:user-1')).toBe('group-2')

    firstSession.unmount()
    renderApp()

    await waitFor(() => {
      expect(screen.getByTestId('active-recipient')).toHaveTextContent('Last planned with')
    })
  })

  it('keeps the saved recipient scoped to its account', async () => {
    window.localStorage.setItem('yventually:last-selected-group:user-1', 'group-2')
    window.localStorage.setItem('yventually:last-selected-group:user-2', 'group-1')
    const { queryClient, rerender } = renderApp()

    await waitFor(() => {
      expect(screen.getByTestId('active-recipient')).toHaveTextContent('Last planned with')
    })

    rerender(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <App username="Jamie" userId="user-2" onLogout={vi.fn().mockResolvedValue(undefined)} />
        </QueryClientProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('active-recipient')).toHaveTextContent('Newest group')
    })
  })
})
