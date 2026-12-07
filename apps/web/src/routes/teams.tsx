import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { teamQueries } from '@/pages/teams/team.queries.ts'
import { TeamsPage } from '@/pages/teams/teams.tsx'

import type { Route } from './+types/teams'

import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export function clientLoader() {
    return null
}

export async function loader() {
    return documentData(client => [
        client
            .infiniteQuery(teamQueries.list({ league: null, search: '' }))
            .catch(noop),
    ])
}

export default function TeamsPageRoute({ loaderData }: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <TeamsPage />
        </HydrationBoundary>
    )
}
