import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { LiveGamePanel } from '@/components/live-game-panel.tsx'

export function PlayerLiveRoute() {
    const { slug } = useParams()
    const { data: player } = useQuery({ queryKey: ['player', slug], queryFn: () => api.player(slug!), enabled: !!slug })
    if (!player) return null
    return (
        <LiveGamePanel
            queryKey={['player-live-game', slug]}
            queryFn={() => api.playerLiveGame(player.slug)}
            emptyMessage="This player is not currently in a live game"
        />
    )
}
