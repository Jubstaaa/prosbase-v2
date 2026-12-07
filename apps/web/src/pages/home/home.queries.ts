import { probuildQueries } from '@/features/probuilds/probuilds.queries.ts'
import { leaderboardQueries } from '@/pages/leaderboard/leaderboard.queries.ts'
import { pentakillQueries } from '@/pages/pentakills/pentakills.queries.ts'
import { streamQueries } from '@/pages/streams/streams.queries.ts'

export const LATEST_BUILDS = 5
export const TOP_PLAYERS = 5
const LIVE_STREAMS = 6
const PENTAKILLS = 4

export const homeQueries = {
    latestBuilds: () => probuildQueries.latest(LATEST_BUILDS),
    liveStreams: () => streamQueries.live(LIVE_STREAMS),
    pentakills: () => pentakillQueries.latest(PENTAKILLS),
    topPlayers: () => leaderboardQueries.top(TOP_PLAYERS),
}
