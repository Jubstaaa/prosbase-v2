import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { PlayerOverviewTab } from '@/pages/player/player-overview.tsx'
import { playerQueries } from '@/pages/player/player.queries.ts'

import type { Route } from './+types/player-overview'

export function clientLoader() {
    return null
}

export async function loader({ params }: Route.LoaderArgs) {
    return documentData(client => [
        client.query(playerQueries.overview(params.slug)).catch(noop),
    ])
}

export default function PlayerOverviewRoute({
    loaderData,
}: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <PlayerOverviewTab />
        </HydrationBoundary>
    )
}
