import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router'

import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { PentakillVideoGrid } from '@/features/pentakills/pentakill-video-grid.tsx'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { usePlayerQuery } from '@/pages/player/use-player.ts'

export function PlayerPentakillsTab() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)

    const hasAccounts = (player?.summoners.length ?? 0) > 0
    const { data, isLoading, isLoadingError, refetch } = useQuery({
        ...playerQueries.pentakills(slug ?? ''),
        enabled: !!slug && hasAccounts,
    })

    if (player && !hasAccounts)
        return <Navigate replace to={`/player/${slug}`} />
    if (isLoadingError)
        return (
            <ErrorMessage
                message="Failed to load this player's pentakills."
                onRetry={() => void refetch()}
            />
        )

    return (
        <PentakillVideoGrid
            emptyMessage="No pentakill videos available for this player yet."
            isLoading={isLoading || !player}
            rows={data?.data ?? []}
        />
    )
}
