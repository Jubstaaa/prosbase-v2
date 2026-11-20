import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

const SCHEDULE_REFETCH_MS = 30_000
const CATALOG_STALE_MS = 10 * 60_000

export const esportsQueries = {
    schedule: () => queryOptions({ queryKey: ['esports', 'schedule'], queryFn: api.esportsSchedule, refetchInterval: SCHEDULE_REFETCH_MS }),
    match: (matchId: string) => queryOptions({ queryKey: ['esports', 'match', matchId], queryFn: () => api.esportsMatch(matchId) }),
    // A timeline is only requested for a finished game, so it never changes.
    timeline: (gameId: string) =>
        queryOptions({ queryKey: ['esports', 'timeline', gameId], queryFn: () => api.esportsTimeline(gameId), staleTime: Infinity }),
    tournaments: () => queryOptions({ queryKey: ['esports', 'tournaments'], queryFn: api.esportsTournaments, staleTime: CATALOG_STALE_MS }),
    standings: (tournamentId: string) =>
        queryOptions({ queryKey: ['esports', 'standings', tournamentId], queryFn: () => api.esportsStandings(tournamentId) }),
}
