import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export const streamQueries = {
    list: (search: string) =>
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.streams({
                    limit: 9,
                    page: pageParam,
                    ...(search ? { search } : {}),
                }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) =>
                meta.hasNextPage ? meta.page + 1 : undefined,
            queryKey: ['streams', 'list', search],
        }),
    live: (limit: number) =>
        queryOptions({
            queryFn: () => api.streams({ limit, page: 1 }),
            queryKey: ['streams', 'live', limit],
        }),
}
