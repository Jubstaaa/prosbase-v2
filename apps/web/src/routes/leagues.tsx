import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { leagueQueries } from '@/pages/leagues/league.queries.ts'
import { LeaguesPage } from '@/pages/leagues/leagues.tsx'

import type { Route } from './+types/leagues'

import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export function clientLoader() {
    return null
}

export default function LeaguesPageRoute({ loaderData }: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <LeaguesPage />
        </HydrationBoundary>
    )
}

export async function loader() {
    return documentData(client => [
        client.infiniteQuery(leagueQueries.list('')).catch(noop),
    ])
}
