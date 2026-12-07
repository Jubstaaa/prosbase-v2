import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { homeQueries } from '@/pages/home/home.queries.ts'
import { HomePage } from '@/pages/home/home.tsx'

import type { Route } from './+types/home'

import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export function clientLoader() {
    return null
}

export default function HomePageRoute({ loaderData }: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <HomePage />
        </HydrationBoundary>
    )
}

export async function loader() {
    return documentData(client => [
        client.query(homeQueries.latestBuilds()).catch(noop),
        client.query(homeQueries.liveStreams()).catch(noop),
        client.query(homeQueries.pentakills()).catch(noop),
        client.query(homeQueries.topPlayers()).catch(noop),
    ])
}
