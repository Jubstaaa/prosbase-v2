import type { LeaderboardQuery } from '@prosbase/shared/player'

import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export const leaderboardQueries = {
    list: (filters: LeaderboardQuery) =>
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.leaderboard({
                    ...filters,
                    limit: 50,
                    page: pageParam,
                }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) =>
                meta.hasNextPage ? meta.page + 1 : undefined,
            queryKey: ['leaderboard', 'list', filters],
        }),
    top: (limit: number) =>
        queryOptions({
            queryFn: () => api.leaderboard({ limit, page: 1 }),
            queryKey: ['leaderboard', 'top', limit],
        }),
}
