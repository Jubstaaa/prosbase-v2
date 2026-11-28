import { queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

const detailKey = (slug: string) => ['players', 'detail', slug] as const

export const playerQueries = {
    detail: (slug: string) =>
        queryOptions({
            queryFn: () => api.player(slug),
            queryKey: detailKey(slug),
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
