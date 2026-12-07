import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import {
    playerListFilters,
    playerQueries,
} from '@/pages/player/player.queries.ts'
import { ProsPage } from '@/pages/pros/pros.tsx'

import type { Route } from './+types/pros'

import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export function clientLoader() {
    return null
}

export async function loader({ params, url }: Route.LoaderArgs) {
    const filters = playerListFilters(
        params.role?.toLowerCase() ?? null,
        url.searchParams.get('search') ?? '',
        url.searchParams.get('women') === 'true'
    )
    return documentData(client => [
        client.infiniteQuery(playerQueries.list(filters)).catch(noop),
    ])
}

export default function ProsPageRoute({ loaderData }: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <ProsPage />
        </HydrationBoundary>
    )
}
