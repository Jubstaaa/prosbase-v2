import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export const leagueQueries = {
    detail: (slug: string) =>
        queryOptions({
            queryFn: () => api.league(slug),
            queryKey: ['leagues', 'detail', slug],
        }),
    list: (search: string) =>
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.leagues({
                    limit: 6,
                    page: pageParam,
                    ...(search ? { search } : {}),
                }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) =>
                meta.hasNextPage ? meta.page + 1 : undefined,
            queryKey: ['leagues', 'list', search],
        }),
}
