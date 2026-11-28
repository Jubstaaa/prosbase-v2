import { type QueryClient, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api.ts'

export function liveGameQuery(
    region: string,
    gameName: string,
    tagLine: string
) {
    return queryOptions({
        queryFn: () => api.liveGame(region, gameName, tagLine),
        queryKey: ['live', region, gameName, tagLine],
    })
}

export function searchLiveGame(
    queryClient: QueryClient,
    region: string,
    gameName: string,
    tagLine: string
) {
    return queryClient.query({
        ...liveGameQuery(region, gameName, tagLine),
        staleTime: 0,
    })
}
