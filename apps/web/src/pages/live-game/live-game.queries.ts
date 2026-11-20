import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

export function liveGameQuery(region: string, gameName: string, tagLine: string) {
    return queryOptions({ queryKey: ['live', region, gameName, tagLine], queryFn: () => api.liveGame(region, gameName, tagLine) })
}

// A search always asks again: "not in game" from a minute ago says nothing about now. The
// answer then seeds the panel, which can show it without a second request.
export function searchLiveGame(queryClient: QueryClient, region: string, gameName: string, tagLine: string) {
    return queryClient.fetchQuery({ ...liveGameQuery(region, gameName, tagLine), staleTime: 0 })
}
