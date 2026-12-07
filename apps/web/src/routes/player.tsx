import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { getQueryClient } from '@/lib/query-client.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { PlayerPage } from '@/pages/player/player.tsx'

import type { Route } from './+types/player'

import { prefetch } from './prefetch.ts'
import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export const clientLoader = prefetch('slug', value =>
    getQueryClient()
        .query(playerQueries.detail(value))
        .catch(() => undefined)
)

export async function loader({ params }: Route.LoaderArgs) {
    return documentData(client => [
        client.query(playerQueries.detail(params.slug)).catch(noop),
    ])
}

export default function PlayerRoute({ loaderData }: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <PlayerPage />
        </HydrationBoundary>
    )
}
