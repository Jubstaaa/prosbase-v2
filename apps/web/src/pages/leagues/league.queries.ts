import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

export const leagueQueries = {
    detail: (slug: string) => queryOptions({ queryKey: ['leagues', 'detail', slug], queryFn: () => api.league(slug) }),
}
