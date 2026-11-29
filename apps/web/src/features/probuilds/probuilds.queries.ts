import type { ProbuildQuery } from '@prosbase/shared/player'

import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

const PAGE_SIZE = 20

export const probuildQueries = {
    detail: (matchId: string) =>
        queryOptions({
            queryFn: () => api.probuildDetail(matchId),
            queryKey: ['probuilds', 'detail', matchId],
        }),
    latest: (limit: number) =>
        queryOptions({
            queryFn: () => api.probuilds({ limit }),
            queryKey: ['probuilds', 'latest', limit],
        }),
    list: (filters: ProbuildQuery) =>
        /* eslint-disable perfectionist/sort-objects */
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.probuilds({
                    ...filters,
                    ...(pageParam === undefined ? {} : { cursor: pageParam }),
                    limit: PAGE_SIZE,
                }),
            initialPageParam: undefined as string | undefined,
            getNextPageParam: lastPage => lastPage.meta.nextCursor ?? undefined,
            queryKey: ['probuilds', 'list', filters],
        }),
    /* eslint-enable perfectionist/sort-objects */
    patches: () =>
        queryOptions({
            queryFn: api.probuildPatches,
            queryKey: ['probuilds', 'patches'],
            staleTime: 60 * 60 * 1000,
        }),
}
