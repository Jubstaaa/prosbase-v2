import { queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

const SCHEDULE_REFETCH_MS = 30_000
const CATALOG_STALE_MS = 10 * 60_000

export const esportsQueries = {
    match: (matchId: string) =>
        queryOptions({
            queryFn: () => api.esportsMatch(matchId),
            queryKey: ['esports', 'match', matchId],
        }),
    schedule: () =>
        queryOptions({
            queryFn: api.esportsSchedule,
            queryKey: ['esports', 'schedule'],
            refetchInterval: SCHEDULE_REFETCH_MS,
        }),
    standings: (tournamentId: string) =>
        queryOptions({
            queryFn: () => api.esportsStandings(tournamentId),
            queryKey: ['esports', 'standings', tournamentId],
        }),

    timeline: (gameId: string) =>
        queryOptions({
            queryFn: () => api.esportsTimeline(gameId),
            queryKey: ['esports', 'timeline', gameId],
            staleTime: Infinity,
        }),
    tournaments: () =>
        queryOptions({
            queryFn: api.esportsTournaments,
            queryKey: ['esports', 'tournaments'],
            staleTime: CATALOG_STALE_MS,
        }),
}
