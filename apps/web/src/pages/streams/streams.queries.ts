import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

export const streamQueries = {
    list: (search: string) =>
        infiniteQueryOptions({
            queryKey: ['streams', 'list', search],
            queryFn: ({ pageParam }) => api.streams({ page: pageParam, limit: 9, ...(search ? { search } : {}) }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) => (meta.hasNextPage ? meta.page + 1 : undefined),
        }),
    live: (limit: number) => queryOptions({ queryKey: ['streams', 'live', limit], queryFn: () => api.streams({ page: 1, limit }) }),
}
