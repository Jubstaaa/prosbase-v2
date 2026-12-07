import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { getQueryClient } from '@/lib/query-client.ts'
import { TeamDetailPage } from '@/pages/teams/team-detail.tsx'
import { teamQueries } from '@/pages/teams/team.queries.ts'

import type { Route } from './+types/team-detail'

import { prefetch } from './prefetch.ts'
import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export const clientLoader = prefetch('slug', value =>
    getQueryClient().query(teamQueries.detail(value)).catch(noop)
)

export async function loader({ params }: Route.LoaderArgs) {
    return documentData(client => [
        client.query(teamQueries.detail(params.slug)).catch(noop),
    ])
}

export default function TeamDetailPageRoute({
    loaderData,
}: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <TeamDetailPage />
        </HydrationBoundary>
    )
}
