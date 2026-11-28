import { queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export const leagueQueries = {
    detail: (slug: string) =>
        queryOptions({
            queryFn: () => api.league(slug),
            queryKey: ['leagues', 'detail', slug],
        }),
}
