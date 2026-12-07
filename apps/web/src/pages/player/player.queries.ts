import type { PlayerListFilters } from '@prosbase/shared/player'

import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

const detailKey = (slug: string) => ['players', 'detail', slug] as const

export function playerListFilters(
    role: null | string,
    search: string,
    womenOnly: boolean
) {
    const filters: PlayerListFilters = {}
    if (role) filters.role = role
    if (search) filters.search = search
    if (womenOnly) filters.women = true
    return filters
}

export const playerQueries = {
    detail: (slug: string) =>
        queryOptions({
            queryFn: () => api.player(slug),
            queryKey: detailKey(slug),
        }),
    list: (filters: PlayerListFilters) =>
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.players({
                    ...filters,
                    ...(pageParam === undefined ? {} : { cursor: pageParam }),
                    limit: 27,
                }),
            initialPageParam: undefined as string | undefined,
            getNextPageParam: lastPage => lastPage.meta.nextCursor ?? undefined,
            queryKey: ['players', 'list', filters],
        }),
    liveGame: (slug: string) =>
        queryOptions({
            queryFn: () => api.playerLiveGame(slug),
            queryKey: [...detailKey(slug), 'live-game'],
        }),
    overview: (slug: string) =>
        queryOptions({
            queryFn: () => api.playerOverview(slug),
            queryKey: [...detailKey(slug), 'overview'],
        }),
    pentakills: (slug: string) =>
        queryOptions({
            queryFn: () => api.playerPentakills(slug),
            queryKey: [...detailKey(slug), 'pentakills'],
            staleTime: 120_000,
        }),
    records: (slug: string) =>
        queryOptions({
            queryFn: () => api.playerRecords(slug),
            queryKey: [...detailKey(slug), 'records'],
        }),
    stats: (slug: string) =>
        queryOptions({
            queryFn: () => api.playerStats(slug),
            queryKey: [...detailKey(slug), 'stats'],
        }),
}
