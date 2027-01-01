import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 0,
    },
  },
})

export const queryKeys = {
  home: (userId: string) => ['home', userId] as const,
  palMessages: (userId: string, groupId: string) => ['pal-messages', userId, groupId] as const,
  planningEvents: (
    userId: string,
    groupId: string,
    startDate: string,
    endDate: string,
  ) => ['planning-events', userId, groupId, startDate, endDate] as const,
  planningEventsForUser: (userId: string) => ['planning-events', userId] as const,
  planningEventReviews: (eventId: string) => ['planning-event-reviews', eventId] as const,
  planningEventDeletion: (eventId: string, userId: string) => (
    ['planning-event-deletion', eventId, userId] as const
  ),
}
