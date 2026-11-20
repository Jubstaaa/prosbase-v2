import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { ProbuildQuery } from '@prosbase/shared'
import { api } from '@/lib/api.ts'

const PAGE_SIZE = 20

export const probuildQueries = {
    list: (filters: ProbuildQuery) =>
        infiniteQueryOptions({
            queryKey: ['probuilds', 'list', filters],
            queryFn: ({ pageParam }) => api.probuilds({ ...filters, cursor: pageParam, limit: PAGE_SIZE }),
            initialPageParam: undefined as string | undefined,
            getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
        }),
    latest: (limit: number) => queryOptions({ queryKey: ['probuilds', 'latest', limit], queryFn: () => api.probuilds({ limit }) }),
    detail: (matchId: string) => queryOptions({ queryKey: ['probuilds', 'detail', matchId], queryFn: () => api.probuildDetail(matchId) }),
    patches: () => queryOptions({ queryKey: ['probuilds', 'patches'], queryFn: api.probuildPatches, staleTime: 60 * 60 * 1000 }),
}
