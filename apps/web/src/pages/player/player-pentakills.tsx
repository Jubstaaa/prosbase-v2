import { Navigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { usePlayerQuery } from '@/pages/player/use-player.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PentakillVideoGrid } from '@/components/pentakill-video-grid.tsx'

export function PlayerPentakillsTab() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)

    const { data, isLoading, isLoadingError, refetch } = useQuery({ ...playerQueries.pentakills(slug ?? ''), enabled: !!slug })

    if (player && (player.summoners?.length ?? 0) === 0) return <Navigate to={`/player/${slug}`} replace />
    if (isLoadingError) return <ErrorMessage message="Failed to load this player's pentakills." onRetry={() => void refetch()} />

    return (
        <PentakillVideoGrid
            rows={data?.data ?? []}
            isLoading={isLoading}
            emptyMessage="No pentakill videos available for this player yet."
        />
    )
}
