import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query'
import { adminApi, type ProfileRequestStatus } from '@/lib/api.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'

type AdminListParams = { page: number; limit: number; search?: string }
type SummonersParams = Parameters<typeof adminApi.getSummoners>[0]
type ManualPlayersParams = Parameters<typeof adminApi.getManualPlayers>[0]

// Everything the dashboard caches starts with 'admin', so a write can refresh one list, or
// every list and option picker that shows the same rows, by prefix.
export const adminKeys = {
    all: ['admin'] as const,
    options: ['admin', 'options'] as const,
    summoners: ['admin', 'summoners'] as const,
    manualPlayers: ['admin', 'manual-players'] as const,
    pentakills: ['admin', 'pentakills'] as const,
    pentakillVideos: ['admin', 'pentakill-videos'] as const,
    seasons: ['admin', 'seasons'] as const,
    profileRequests: ['admin', 'profile-requests'] as const,
}

// A shared browser must not keep dashboard rows in memory once nobody is signed in. Called only
// after the dashboard pages are gone, so no mounted page refetches what was just removed.
export function forgetAdminData(queryClient: QueryClient) {
    queryClient.removeQueries({ queryKey: adminKeys.all })
}

// Pages keep showing the previous page of rows while the next one loads.
const paged = { placeholderData: keepPreviousData } as const

export const adminQueries = {
    // Always re-checked: a session can end on the server at any time.
    session: () => queryOptions({ queryKey: ADMIN_SESSION_QUERY_KEY, queryFn: adminApi.me, staleTime: 0, retry: false }),
    summoners: (params: SummonersParams) =>
        queryOptions({ ...paged, queryKey: [...adminKeys.summoners, params], queryFn: () => adminApi.getSummoners(params) }),
    manualPlayers: (params: ManualPlayersParams) =>
        queryOptions({ ...paged, queryKey: [...adminKeys.manualPlayers, params], queryFn: () => adminApi.getManualPlayers(params) }),
    pentakills: (params: AdminListParams) =>
        queryOptions({ ...paged, queryKey: [...adminKeys.pentakills, params], queryFn: () => adminApi.getPentakills(params) }),
    pentakillVideos: (params: AdminListParams) =>
        queryOptions({ ...paged, queryKey: [...adminKeys.pentakillVideos, params], queryFn: () => adminApi.getPentakillVideos(params) }),
    seasons: () => queryOptions({ queryKey: adminKeys.seasons, queryFn: adminApi.getSeasons }),
    profileRequests: (params: { page: number; limit: number; status?: ProfileRequestStatus }) =>
        queryOptions({ ...paged, queryKey: [...adminKeys.profileRequests, params], queryFn: () => adminApi.getProfileRequests(params) }),
}
