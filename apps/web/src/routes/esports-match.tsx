import { esportsQueries } from '@/features/esports/esports.queries.ts'
import { getQueryClient } from '@/lib/query-client.ts'

import { prefetch } from './prefetch.ts'

export { EsportsMatchPage as default } from '@/pages/esports/esports-match.tsx'

export const clientLoader = prefetch('matchId', value =>
    getQueryClient()
        .query(esportsQueries.match(value))
        .catch(() => undefined)
)

export function loader() {
    return null
}
