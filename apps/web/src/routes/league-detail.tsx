import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { getQueryClient } from '@/lib/query-client.ts'
import { LeagueDetailPage } from '@/pages/leagues/league-detail.tsx'
import { leagueQueries } from '@/pages/leagues/league.queries.ts'

import type { Route } from './+types/league-detail'

import { prefetch } from './prefetch.ts'
import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export const clientLoader = prefetch('slug', value =>
    getQueryClient().query(leagueQueries.detail(value)).catch(noop)
)

export default function LeagueDetailPageRoute({
    loaderData,
}: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <LeagueDetailPage />
        </HydrationBoundary>
    )
}

export async function loader({ params }: Route.LoaderArgs) {
    return documentData(client => [
        client.query(leagueQueries.detail(params.slug)).catch(noop),
    ])
}
