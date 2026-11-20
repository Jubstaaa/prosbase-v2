import { useParams } from 'react-router-dom'
import { LiveGamePanel } from '@/features/probuilds/live-game-panel.tsx'
import { usePlayerQuery } from '@/pages/player/player.hooks.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'

export function PlayerLiveRoute() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    if (!player) return null
    return <LiveGamePanel query={playerQueries.liveGame(player.slug)} emptyMessage="This player is not currently in a live game" />
}
