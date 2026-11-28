import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export const pentakillQueries = {
    latest: (limit: number) =>
        queryOptions({
            queryFn: () => api.pentakillVideos({ limit, page: 1 }),
            queryKey: ['pentakill-videos', 'latest', limit],
        }),
    list: (playerSlug: null | string) =>
        /* eslint-disable perfectionist/sort-objects */
        infiniteQueryOptions({
            queryFn: ({ pageParam }) =>
                api.pentakillVideos({
                    limit: 20,
                    page: pageParam,
                    player: playerSlug ?? undefined,
                }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) =>
                meta.hasNextPage ? meta.page + 1 : undefined,
            queryKey: ['pentakill-videos', 'list', playerSlug],
        }),
    /* eslint-enable perfectionist/sort-objects */
}
