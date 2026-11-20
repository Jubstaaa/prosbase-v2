import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

export const pentakillQueries = {
    list: (playerSlug: string | null) =>
        infiniteQueryOptions({
            queryKey: ['pentakill-videos', 'list', playerSlug],
            queryFn: ({ pageParam }) => api.pentakillVideos({ player: playerSlug ?? undefined, page: pageParam, limit: 20 }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) => (meta.hasNextPage ? (meta.page ?? 1) + 1 : undefined),
        }),
    latest: (limit: number) =>
        queryOptions({ queryKey: ['pentakill-videos', 'latest', limit], queryFn: () => api.pentakillVideos({ page: 1, limit }) }),
}
