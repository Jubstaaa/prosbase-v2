import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { LeaderboardQuery } from '@prosbase/shared'
import { api } from '@/lib/api.ts'

type LeaderboardPageParam = { page: number; version?: string }

const FIRST_PAGE: LeaderboardPageParam = { page: 1 }

export const leaderboardQueries = {
    // Later pages carry the snapshot version of the first, so paging never mixes two rankings.
    list: (filters: LeaderboardQuery) =>
        infiniteQueryOptions({
            queryKey: ['leaderboard', 'list', filters],
            queryFn: ({ pageParam }) => api.leaderboard({ ...filters, page: pageParam.page, version: pageParam.version, limit: 50 }),
            initialPageParam: FIRST_PAGE,
            getNextPageParam: ({ meta }) => (meta.hasNextPage ? { page: meta.page + 1, version: meta.version } : undefined),
        }),
    top: (limit: number) => queryOptions({ queryKey: ['leaderboard', 'top', limit], queryFn: () => api.leaderboard({ page: 1, limit }) }),
}
