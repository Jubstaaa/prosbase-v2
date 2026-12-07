import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { latestDdragonVersion } from '@/lib/lol/ddragon-version.server.ts'
import { ddragonQueries } from '@/lib/lol/ddragon.ts'
import { ChampionsPage } from '@/pages/champions/champions.tsx'

import type { Route } from './+types/champions'

import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export default function ChampionsPageRoute({
    loaderData,
}: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <ChampionsPage />
        </HydrationBoundary>
    )
}

export function clientLoader() {
    return null
}

export async function loader() {
    const version = await latestDdragonVersion()
    return documentData(client => [
        client.query(ddragonQueries.champions(version)).catch(noop),
    ])
}
