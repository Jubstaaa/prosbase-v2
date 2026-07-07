import { Navigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { PlayerProbuilds } from '@/components/player-probuilds.tsx'

export function PlayerProbuildsRoute() {
    const { slug } = useParams()
    const { data: player } = useQuery({ queryKey: ['player', slug], queryFn: () => api.player(slug!), enabled: !!slug })
    if (player && (player.summoners?.length ?? 0) === 0) return <Navigate to={`/player/${slug}`} replace />
    if (!player) return null
    return <PlayerProbuilds playerSlug={player.slug} />
}
