import { HydrationBoundary, noop } from '@tanstack/react-query'

import { documentData } from '@/lib/document-data.server.ts'
import { latestDdragonVersion } from '@/lib/lol/ddragon-version.server.ts'
import { ddragonQueries, findChampion } from '@/lib/lol/ddragon.ts'
import { ChampionDetailPage } from '@/pages/champions/champion-detail.tsx'

import type { Route } from './+types/champion-detail'

import { SERVER_RENDERED } from './route-handle.ts'

export const handle = SERVER_RENDERED

export default function ChampionDetailPageRoute({
    loaderData,
}: Route.ComponentProps) {
    return (
        <HydrationBoundary state={loaderData ?? undefined}>
            <ChampionDetailPage />
        </HydrationBoundary>
    )
}

export function clientLoader() {
    return null
}

export async function loader({ params }: Route.LoaderArgs) {
    const version = await latestDdragonVersion()
    return documentData(client => [
        client
            .query(ddragonQueries.champions(version))
            .then(champions => {
                const champion = findChampion(champions, params.slug)
                return (
                    champion &&
                    client.query(
                        ddragonQueries.championDetail(version, champion.id)
                    )
                )
            })
            .catch(noop),
    ])
}
