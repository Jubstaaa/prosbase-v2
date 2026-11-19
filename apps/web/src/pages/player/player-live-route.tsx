import { useParams } from 'react-router-dom'
import { api } from '@/lib/api.ts'
import { LiveGamePanel } from '@/features/probuilds/live-game-panel.tsx'
import { usePlayerQuery } from '@/pages/player/player.hooks.ts'

export function PlayerLiveRoute() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    if (!player) return null
    return (
        <LiveGamePanel
            queryKey={['player-live-game', slug]}
            queryFn={() => api.playerLiveGame(player.slug)}
            emptyMessage="This player is not currently in a live game"
        />
    )
}
