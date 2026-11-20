import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

const detailKey = (slug: string) => ['players', 'detail', slug] as const

export const playerQueries = {
    detail: (slug: string) => queryOptions({ queryKey: detailKey(slug), queryFn: () => api.player(slug) }),
    overview: (slug: string) => queryOptions({ queryKey: [...detailKey(slug), 'overview'], queryFn: () => api.playerOverview(slug) }),
    stats: (slug: string) => queryOptions({ queryKey: [...detailKey(slug), 'stats'], queryFn: () => api.playerStats(slug) }),
    records: (slug: string) => queryOptions({ queryKey: [...detailKey(slug), 'records'], queryFn: () => api.playerRecords(slug) }),
    pentakills: (slug: string) =>
        queryOptions({ queryKey: [...detailKey(slug), 'pentakills'], queryFn: () => api.playerPentakills(slug), staleTime: 120_000 }),
    liveGame: (slug: string) => queryOptions({ queryKey: [...detailKey(slug), 'live-game'], queryFn: () => api.playerLiveGame(slug) }),
}
