import {
    keepPreviousData,
    type QueryClient,
    queryOptions,
} from '@tanstack/react-query'

import { adminApi, type ProfileRequestStatus } from '@/lib/admin-api.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'

interface AdminListParams {
    limit: number
    page: number
    search?: string | undefined
}
type ManualPlayersParams = Parameters<typeof adminApi.getManualPlayers>[0]
type SummonersParams = Parameters<typeof adminApi.getSummoners>[0]

export const adminKeys = {
    all: ['admin'] as const,
    manualPlayers: ['admin', 'manual-players'] as const,
    options: ['admin', 'options'] as const,
    pentakills: ['admin', 'pentakills'] as const,
    pentakillVideos: ['admin', 'pentakill-videos'] as const,
    profileRequests: ['admin', 'profile-requests'] as const,
    seasons: ['admin', 'seasons'] as const,
    summoners: ['admin', 'summoners'] as const,
}

export function forgetAdminData(queryClient: QueryClient) {
    queryClient.removeQueries({ queryKey: adminKeys.all })
}

const paged = { placeholderData: keepPreviousData } as const

export const adminQueries = {
    manualPlayers: (params: ManualPlayersParams) =>
        queryOptions({
            ...paged,
            queryFn: () => adminApi.getManualPlayers(params),
            queryKey: [...adminKeys.manualPlayers, params],
        }),
    pentakills: (params: AdminListParams) =>
        queryOptions({
            ...paged,
            queryFn: () => adminApi.getPentakills(params),
            queryKey: [...adminKeys.pentakills, params],
        }),
    pentakillVideos: (params: AdminListParams) =>
        queryOptions({
            ...paged,
            queryFn: () => adminApi.getPentakillVideos(params),
            queryKey: [...adminKeys.pentakillVideos, params],
        }),
    profileRequests: (params: {
        limit: number
        page: number
        status?: ProfileRequestStatus | undefined
    }) =>
        queryOptions({
            ...paged,
            queryFn: () => adminApi.getProfileRequests(params),
            queryKey: [...adminKeys.profileRequests, params],
        }),
    seasons: () =>
        queryOptions({
            queryFn: adminApi.getSeasons,
            queryKey: adminKeys.seasons,
        }),
    session: () =>
        queryOptions({
            queryFn: adminApi.me,
            queryKey: ADMIN_SESSION_QUERY_KEY,
            retry: false,
            staleTime: 0,
        }),
    summoners: (params: SummonersParams) =>
        queryOptions({
            ...paged,
            queryFn: () => adminApi.getSummoners(params),
            queryKey: [...adminKeys.summoners, params],
        }),
}
