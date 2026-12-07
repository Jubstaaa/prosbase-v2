import { queryOptions } from '@tanstack/react-query'

import { probuildQueries } from '@/features/probuilds/probuilds.queries.ts'
import { api } from '@/lib/api.ts'
import { leaderboardQueries } from '@/pages/leaderboard/leaderboard.queries.ts'
import { pentakillQueries } from '@/pages/pentakills/pentakills.queries.ts'
import { streamQueries } from '@/pages/streams/streams.queries.ts'

export const LATEST_BUILDS = 5
const POPULAR_CHAMPIONS = 8
export const TOP_PLAYERS = 5
const LIVE_STREAMS = 6
const PENTAKILLS = 4

export const homeQueries = {
    latestBuilds: () => probuildQueries.latest(LATEST_BUILDS),
    liveStreams: () => streamQueries.live(LIVE_STREAMS),
    pentakills: () => pentakillQueries.latest(PENTAKILLS),
    popularChampions: () =>
        queryOptions({
            queryFn: () => api.popularChampions(POPULAR_CHAMPIONS),
            queryKey: ['champion-stats', 'popular', POPULAR_CHAMPIONS],
        }),
    topPlayers: () => leaderboardQueries.top(TOP_PLAYERS),
}
