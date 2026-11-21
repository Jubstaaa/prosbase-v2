import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

export const teamQueries = {
    detail: (slug: string) => queryOptions({ queryKey: ['teams', 'detail', slug], queryFn: () => api.team(slug) }),
}
