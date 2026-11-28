import { useParams } from 'react-router'

import { LiveGamePanel } from '@/features/probuilds/live-game-panel.tsx'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { usePlayerQuery } from '@/pages/player/use-player.ts'

export function PlayerLiveRoute() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    if (!player) return null
    return (
        <LiveGamePanel
            emptyMessage="This player is not currently in a live game"
            query={playerQueries.liveGame(player.slug)}
        />
    )
}
