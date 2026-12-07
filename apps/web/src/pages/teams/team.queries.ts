import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api, type TeamListPage } from '@/lib/api.ts'

export interface TeamListFilters {
    league: null | string
    search: string
}

export const teamQueries = {
    detail: (slug: string) =>
        queryOptions({
            queryFn: () => api.team(slug),
            queryKey: ['teams', 'detail', slug],
        }),
    list: ({ league, search }: TeamListFilters) =>
        infiniteQueryOptions({
            queryFn: ({ pageParam }): Promise<TeamListPage> =>
                api.teams({
                    limit: 50,
                    page: pageParam,
                    ...(search ? { search } : {}),
                    ...(league ? { league } : {}),
                }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) =>
                meta.hasNextPage ? meta.page + 1 : undefined,
            queryKey: ['teams', 'list', { league, search }],
        }),
}
