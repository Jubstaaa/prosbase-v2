import type { LeaderboardQuery } from '@prosbase/shared/player'

import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

interface LeaderboardPageParam {
    page: number
    version?: string | undefined
}

const FIRST_PAGE: LeaderboardPageParam = { page: 1 }

export const leaderboardQueries = {
    list: (filters: LeaderboardQuery) =>
        /* eslint-disable perfectionist/sort-objects */
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.leaderboard({
                    ...filters,
                    limit: 50,
                    page: pageParam.page,
                    ...(pageParam.version === undefined
                        ? {}
                        : { version: pageParam.version }),
                }),
            initialPageParam: FIRST_PAGE,
            getNextPageParam: ({ meta }) =>
                meta.hasNextPage
                    ? { page: meta.page + 1, version: meta.version }
                    : undefined,
            queryKey: ['leaderboard', 'list', filters],
        }),
    /* eslint-enable perfectionist/sort-objects */
    top: (limit: number) =>
        queryOptions({
            queryFn: () => api.leaderboard({ limit, page: 1 }),
            queryKey: ['leaderboard', 'top', limit],
        }),
}
