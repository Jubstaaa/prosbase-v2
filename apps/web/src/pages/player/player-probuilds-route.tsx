import { Navigate, useParams } from 'react-router-dom'
import { PlayerProbuilds } from '@/pages/player/player-probuilds.tsx'
import { usePlayerQuery } from '@/pages/player/player.hooks.ts'

export function PlayerProbuildsRoute() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    if (player && (player.summoners?.length ?? 0) === 0) return <Navigate to={`/player/${slug}`} replace />
    if (!player) return null
    return <PlayerProbuilds playerSlug={player.slug} />
}
