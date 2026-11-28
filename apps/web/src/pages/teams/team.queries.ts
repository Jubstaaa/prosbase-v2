import { queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export const teamQueries = {
    detail: (slug: string) =>
        queryOptions({
            queryFn: () => api.team(slug),
            queryKey: ['teams', 'detail', slug],
        }),
}
